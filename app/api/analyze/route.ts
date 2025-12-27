import { NextResponse } from 'next/server';
import { appendLog, recordTelemetry } from '../../../lib/log';

type ReqBody = {
  nameA?: string;
  nameB?: string;
  argumentA?: string;
  argumentB?: string;
  mode?: 'petty' | 'productive';
};

function heuristicScore(text: string) {
  const lenScore = Math.min(8, Math.floor(text.length / 60));
  const evidenceMatches = (text.match(/because|evidence|research|study|data|cite/gi) || []).length;
  const score = Math.min(10, Math.max(1, lenScore + evidenceMatches + 1));
  return score;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as ReqBody;
    const nameA = (body.nameA || 'Person A').trim();
    const nameB = (body.nameB || 'Person B').trim();
    const argumentA = (body.argumentA || '').trim();
    const argumentB = (body.argumentB || '').trim();
    const mode = (body.mode || 'petty') as 'petty' | 'productive';

    if (!argumentA || !argumentB) {
      return NextResponse.json({ error: 'Both arguments are required.' }, { status: 400 });
    }

    // Simple content safety check to avoid obvious toxic words.
    const bannedWords = ['idiot', 'stupid', 'dumb', 'kill'];
    const lowered = (argumentA + ' ' + argumentB).toLowerCase();
    for (const w of bannedWords) {
      if (lowered.includes(w)) {
        return NextResponse.json({ error: 'Please rephrase to remove insults or violent language.' }, { status: 400 });
      }
    }

    // If external LLM credentials are available, forward to the appropriate provider.
    const claudeKey = process.env.CLAUDE_API_KEY || process.env.ANTHROPIC_API_KEY;
    const grokKey = process.env.GROK_API_KEY;
    const grokUrl = process.env.GROK_API_URL; // e.g. configured by deployer; required for Grok

    // Generic fetch with simple retries/backoff
    async function fetchWithRetries(url: string, opts: any, retries = 2, backoff = 300) {
      let lastErr: any = null;
      for (let i = 0; i <= retries; i++) {
        const start = Date.now();
        try {
          const res = await fetch(url, opts);
          const text = await res.text();
          const latency = Date.now() - start;
          return { ok: res.ok, status: res.status, text, latency };
        } catch (err) {
          lastErr = err;
          if (i < retries) await new Promise((r) => setTimeout(r, backoff * (i + 1)));
        }
      }
      throw lastErr;
    }

    async function callClaude(prompt: string) {
      const url = 'https://api.anthropic.com/v1/messages';
      const body = JSON.stringify({ model: 'claude-4.5', max_tokens: 1000, messages: [{ role: 'user', content: prompt }] });
      const opts = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${claudeKey}` }, body };
      const start = Date.now();
      const res = await fetchWithRetries(url, opts, 2, 400);
      await recordTelemetry({ model: 'claude-4.5', mode: 'productive', success: res.ok, latencyMs: res.latency, promptLength: prompt.length, responseLength: res.text?.length });
      return res.text;
    }

    async function callGrok(prompt: string) {
      const url = grokUrl!;
      const body = JSON.stringify({ prompt });
      const opts = { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${grokKey}` }, body };
      const res = await fetchWithRetries(url, opts, 2, 300);
      await recordTelemetry({ model: 'grok-2', mode: 'petty', success: res.ok, latencyMs: res.latency, promptLength: prompt.length, responseLength: res.text?.length });
      return res.text;
    }

    // Helper: fallback petty heuristic
    const pettyFallback = () => {
      const scoreA = heuristicScore(argumentA);
      const scoreB = heuristicScore(argumentB);
      const winner = scoreA === scoreB ? 'Tie' : (scoreA > scoreB ? nameA : nameB);
      const analysis = `Based on a quick heuristic: ${winner === 'Tie' ? 'both sides made comparable points' : `${winner} presented a stronger case`}. Scores are computed from length and presence of evidence-like words.`;

      return {
        winner,
        nameA,
        nameB,
        scores: { [nameA]: `${scoreA}`, [nameB]: `${scoreB}` },
        analysis,
        timestamp: new Date().toISOString(),
        argumentA: argumentA.substring(0, 200),
        argumentB: argumentB.substring(0, 200),
        mode,
      };
    };

    // Productive mode: try to call Claude Sonnet 4 if key present
      // Productive mode: prefer Claude 4.5, else heuristic
      if (mode === 'productive') {
        if (claudeKey) {
          try {
            const prompt = `You are a calm, empathetic mediator. Given two perspectives, acknowledge emotions and merits of both sides, avoid assigning blame, and propose a concrete, actionable compromise or next step. Output as JSON: {"analysis":"...","suggested_compromise":"..."}.\n\nPerson A (name: ${nameA}): ${argumentA}\n\nPerson B (name: ${nameB}): ${argumentB}`;

            const text = await callClaude(prompt);
            let parsed: any = null;
            try {
              const match = text.match(/\{[\s\S]*\}/m);
              if (match) parsed = JSON.parse(match[0]);
            } catch (e) {
              parsed = null;
            }

            const extracted = parsed ? JSON.stringify(parsed) : text;
            const suggestedMatch = extracted.match(/"suggested_compromise"\s*:\s*"([^\"]+)"/i);
            const analysisMatch = extracted.match(/"analysis"\s*:\s*"([^\"]+)"/i);
            const analysis = analysisMatch ? analysisMatch[1] : extracted;
            const suggested = suggestedMatch ? suggestedMatch[1] : '';

            const result = {
              winner: 'No scoreboard',
              nameA,
              nameB,
              scores: {},
              analysis: analysis,
              suggested_compromise: suggested,
              timestamp: new Date().toISOString(),
              argumentA: argumentA.substring(0, 200),
              argumentB: argumentB.substring(0, 200),
              mode,
            };

            await appendLog({ type: 'debate', provider: 'claude', mode, nameA, nameB, summary: { suggested: suggested?.slice(0, 140) } });
            return NextResponse.json(result);
          } catch (err) {
            console.error('Claude proxy error:', err);
            await appendLog({ type: 'error', service: 'claude', error: String(err), mode, nameA, nameB });
          }
        }

        // Heuristic productive fallback
        const emotionWords = (text: string) => {
          const words = ['angry', 'upset', 'frustrat', 'hurt', 'sad', 'annoy', 'worried'];
          return words.filter((w) => text.toLowerCase().includes(w));
        };

        const emotionsA = emotionWords(argumentA);
        const emotionsB = emotionWords(argumentB);
        const meritsA = heuristicScore(argumentA);
        const meritsB = heuristicScore(argumentB);

        const analysis = `I hear that ${nameA}${emotionsA.length ? ` may feel ${emotionsA.join(', ')}` : ''} and ${nameB}${emotionsB.length ? ` may feel ${emotionsB.join(', ')}` : ''}. Both perspectives have merits: ${nameA}'s points (score ${meritsA}) and ${nameB}'s points (score ${meritsB}). A suggested path forward is to identify one small compromise both can accept — for example, try a short-term trial of a middle-ground option for two weeks, then re-evaluate together.`;

        return NextResponse.json({
          winner: 'No scoreboard',
          nameA,
          nameB,
          scores: {},
          analysis,
          timestamp: new Date().toISOString(),
          argumentA: argumentA.substring(0, 200),
          argumentB: argumentB.substring(0, 200),
          mode,
        });
      }

      // Petty mode: prefer Grok if configured, else fallback to heuristic
      if (mode === 'petty') {
        if (grokKey && grokUrl) {
          try {
            const prompt = `You are a playful debate judge. Given two short arguments, provide a concise score out of 10 for each, name the stronger argument, and give a 1-2 sentence lighthearted analysis. Output in JSON: {"winner":"...","scores":{"A":X,"B":Y},"analysis":"..."}.\n\nA (${nameA}): ${argumentA}\n\nB (${nameB}): ${argumentB}`;

            const text = await callGrok(prompt);
            let parsed: any = null;
            try {
              const match = text.match(/\{[\s\S]*\}/m);
              if (match) parsed = JSON.parse(match[0]);
            } catch (e) {
              parsed = null;
            }

            if (parsed) {
              const winner = parsed.winner || (parsed.scores && (parsed.scores.A > parsed.scores.B ? nameA : nameB)) || 'Tie';
              const scoreA = parsed.scores?.A ?? '?';
              const scoreB = parsed.scores?.B ?? '?';
              const analysis = parsed.analysis || text;
              await appendLog({ type: 'debate', provider: 'grok', mode, nameA, nameB, summary: { winner, scoreA, scoreB } });
              return NextResponse.json({
                winner,
                nameA,
                nameB,
                scores: { [nameA]: `${scoreA}`, [nameB]: `${scoreB}` },
                analysis,
                timestamp: new Date().toISOString(),
                argumentA: argumentA.substring(0, 200),
                argumentB: argumentB.substring(0, 200),
                mode,
              });
            }
          } catch (err) {
            console.error('Grok proxy error:', err);
            await appendLog({ type: 'error', service: 'grok', error: String(err), mode, nameA, nameB });
          }
        }

        // Fallback petty heuristic
        return NextResponse.json(pettyFallback());
      }

    // Default fallback
    return NextResponse.json(pettyFallback());
  } catch (err) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
