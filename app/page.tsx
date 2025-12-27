'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Scale, Trophy, AlertCircle, Share2, TrendingUp, BarChart3, Mic, Square } from 'lucide-react';

export default function DebateMate() {
  const [nameA, setNameA] = useState('');
  const [nameB, setNameB] = useState('');
  const [argumentA, setArgumentA] = useState('');
  const [argumentB, setArgumentB] = useState('');

  type AnalysisResult = {
    winner: string;
    nameA: string;
    nameB: string;
    scores: { [key: string]: string };
    analysis: string;
    timestamp: string;
    argumentA: string;
    argumentB: string;
    mode?: 'petty' | 'productive';
  };

  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [mode, setMode] = useState<'petty' | 'productive'>('petty');
  const [loading, setLoading] = useState(false);
  const [sharePublic, setSharePublic] = useState(false);
  const [error, setError] = useState('');
  const [showStats, setShowStats] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [history, setHistory] = useState<AnalysisResult[]>([]);
  const [recordingA, setRecordingA] = useState(false);
  const [recordingB, setRecordingB] = useState(false);
  const mediaRecorderA = useRef<MediaRecorder | null>(null);
const mediaRecorderB = useRef<MediaRecorder | null>(null);
const audioChunksA = useRef<Blob[]>([]);
const audioChunksB = useRef<Blob[]>([]);

  useEffect(() => {
    const savedStats = localStorage.getItem('debateStats');
    const savedHistory = localStorage.getItem('debateHistory');
    if (savedStats) setStats(JSON.parse(savedStats) as Record<string, number>);
    if (savedHistory) setHistory(JSON.parse(savedHistory) as AnalysisResult[]);
  }, []);

  const startRecording = async (person: string) => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      
      if (person === 'A') {
        mediaRecorderA.current = mediaRecorder;
        audioChunksA.current = [];
        setRecordingA(true);
        
        mediaRecorder.ondataavailable = (e) => {
          audioChunksA.current.push(e.data);
        };
        
        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunksA.current, { type: 'audio/wav' });
          const text = await transcribeAudio(audioBlob);
          setArgumentA(text);
          stream.getTracks().forEach(track => track.stop());
        };
      } else {
        mediaRecorderB.current = mediaRecorder;
        audioChunksB.current = [];
        setRecordingB(true);
        
        mediaRecorder.ondataavailable = (e) => {
          audioChunksB.current.push(e.data);
        };
        
        mediaRecorder.onstop = async () => {
          const audioBlob = new Blob(audioChunksB.current, { type: 'audio/wav' });
          const text = await transcribeAudio(audioBlob);
          setArgumentB(text);
          stream.getTracks().forEach(track => track.stop());
        };
      }
      
      mediaRecorder.start();
    } catch (err) {
      setError('Microphone access denied. Please enable microphone permissions.');
      console.error(err);
    }
  };

  const stopRecording = (person: string) => {
    if (person === 'A' && mediaRecorderA.current) {
      mediaRecorderA.current.stop();
      setRecordingA(false);
    } else if (person === 'B' && mediaRecorderB.current) {
      mediaRecorderB.current.stop();
      setRecordingB(false);
    }
  };

  const transcribeAudio = async (audioBlob: Blob) => {
    // For MVP, we'll use a placeholder
    // In production, integrate with Whisper API or similar
    return "[Voice transcription coming soon - for now, please type your perspective]";
  };

  const judgeDebate = async () => {
    const name1 = nameA.trim() || 'Person A';
    const name2 = nameB.trim() || 'Person B';

    if (!argumentA.trim() || !argumentB.trim()) {
      setError('Both sides need to be filled in!');
      return;
    }

    setLoading(true);
    setError('');
    setResult(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nameA: name1, nameB: name2, argumentA, argumentB, mode }),
      });

      const data = await response.json();

      if (data && !data.error) {
        const newResult = {
          winner: data.winner,
          nameA: data.nameA,
          nameB: data.nameB,
          scores: data.scores,
          analysis: data.analysis,
          timestamp: data.timestamp,
          argumentA: data.argumentA,
          argumentB: data.argumentB,
          mode: data.mode || mode,
        };

        setResult(newResult);

        // Update stats by name only for petty mode
        const newStats = { ...stats };
        if (newResult.mode === 'petty') {
          if (!newStats[name1]) newStats[name1] = 0;
          if (!newStats[name2]) newStats[name2] = 0;
          if (newResult.winner === name1) newStats[name1]++;
          if (newResult.winner === name2) newStats[name2]++;
          setStats(newStats);
          localStorage.setItem('debateStats', JSON.stringify(newStats));
        }

        // Add to history (keep both petty and productive)
        const newHistory = [{ ...newResult }, ...history].slice(0, 50);
        setHistory(newHistory);
        localStorage.setItem('debateHistory', JSON.stringify(newHistory));
      } else {
        setError(data.error || 'Analysis failed.');
      }
    } catch (err) {
      setError('Analysis failed. Please try again!');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setArgumentA('');
    setArgumentB('');
    setResult(null);
    setError('');
  };

  const shareResult = () => {
    if (!result) return;
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 800;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setError('Unable to generate image: Canvas context is not available.');
      return;
    }
    
    // Background gradient
    const gradient = ctx.createLinearGradient(0, 0, 0, 800);
    gradient.addColorStop(0, '#7c3aed');
    gradient.addColorStop(1, '#4f46e5');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 600, 800);
    
    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('💡 Debate Analysis', 300, 100);
    
    // Winner announcement / Mode
    ctx.font = 'bold 28px Arial';
    if (result.mode === 'petty') {
      ctx.fillText(`${result.winner} made the`, 300, 170);
      ctx.fillText('stronger argument', 300, 205);

      // Scores
      ctx.font = 'bold 56px Arial';
      ctx.fillStyle = '#fbbf24';
      const scoreA = result.scores?.[result.nameA] || '?';
      const scoreB = result.scores?.[result.nameB] || '?';
      ctx.fillText(`${scoreA} - ${scoreB}`, 300, 290);

      ctx.font = '18px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${result.nameA} vs ${result.nameB}`, 300, 330);
    } else {
      ctx.fillText('Productive Mode — Suggested Resolution', 300, 180);
      ctx.font = '18px Arial';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${result.nameA} vs ${result.nameB}`, 300, 220);
    }
    
    // Analysis box
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(50, 380, 500, 180);
    
    ctx.fillStyle = '#ffffff';
    ctx.font = '22px Arial';
    ctx.textAlign = 'left';
    const words = result.analysis.split(' ');
    let line = '';
    let y = 420;
    for (let word of words) {
      const testLine = line + word + ' ';
      if (ctx.measureText(testLine).width > 480 && line !== '') {
        ctx.fillText(line, 70, y);
        line = word + ' ';
        y += 32;
        if (y > 540) break;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line, 70, y);
    
    // Footer
    ctx.textAlign = 'center';
    ctx.font = '20px Arial';
    ctx.fillText('DebateMate.app', 300, 720);
    ctx.font = '16px Arial';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    const shareLabel = sharePublic ? 'Shared publicly' : 'Private';
    ctx.fillText(`${shareLabel} — Improve your arguments together`, 300, 750);
    
    canvas.toBlob((blob) => {
      if (!blob) {
        setError('Unable to generate image blob.');
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'debate-analysis.png';
      a.click();
    });
  };

  const tweetShare = () => {
    if (!result) return;
    const text = result.mode === 'petty'
      ? `${result.winner} made the stronger argument — ${result.nameA} vs ${result.nameB}. ${result.analysis}`
      : `Productive discussion between ${result.nameA} and ${result.nameB}: ${result.analysis}`;
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const emailShare = () => {
    if (!result) return;
    const subject = `Debate result: ${result.nameA} vs ${result.nameB}`;
    const body = `Result:\n${result.analysis}\n\nMode: ${result.mode}\n\n--\nShared from Debate Mate`;
    const mailto = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.location.href = mailto;
  };

  const resetStats = () => {
    if (confirm('Reset all stats and history? This cannot be undone.')) {
      setStats({});
      setHistory([]);
      localStorage.removeItem('debateStats');
      localStorage.removeItem('debateHistory');
    }
  };

  const totalDebates = Object.values(stats).reduce((sum, val) => sum + val, 0);

  if (showStats) {
    const sortedStats = Object.entries(stats).sort((a, b) => b[1] - a[1]);
    
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900 p-6 flex items-center justify-center">
        <div className="w-full max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
          <button
            onClick={() => setShowStats(false)}
            className="mb-6 text-white hover:text-purple-200"
          >
            ← Back
          </button>
          
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8">
            <div className="text-center mb-8">
              <BarChart3 className="w-16 h-16 text-purple-600 mx-auto mb-4" />
              <h2 className="text-3xl font-bold text-gray-800">Your Track Record</h2>
              <p className="text-gray-600 text-sm mt-2">See where you can improve</p>
            </div>

            {sortedStats.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No debates analyzed yet!</p>
            ) : (
              <>
                <div className="space-y-4 mb-8">
                  {sortedStats.map(([name, wins], idx) => (
                    <div key={name} className="bg-purple-50 rounded-lg p-6 border-2 border-purple-200">
                      <div className="flex justify-between items-center">
                        <div>
                          <span className="text-lg font-bold text-gray-800">{name}</span>
                          {idx === 0 && <span className="ml-2 text-xl">🏆</span>}
                        </div>
                        <div className="text-right">
                          <p className="text-3xl font-bold text-purple-600">{wins}</p>
                          <p className="text-xs text-gray-500">stronger arguments</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="bg-gray-50 rounded-lg p-4 mb-6">
                  <div className="flex justify-between items-center">
                    <span className="text-gray-700">Total Debates Analyzed</span>
                    <span className="font-bold text-xl">{totalDebates}</span>
                  </div>
                </div>
              </>
            )}

            <button
              onClick={resetStats}
              className="w-full py-4 text-lg bg-red-500 text-white font-semibold rounded-full hover:bg-red-600 transition-all shadow-md"
            >
              Reset All Stats
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (showHistory) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900 p-6 flex items-center justify-center">
        <div className="w-full max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
          <button
            onClick={() => setShowHistory(false)}
            className="mb-6 text-white hover:text-purple-200"
          >
            ← Back
          </button>
          
          <div className="bg-white/95 backdrop-blur-sm rounded-3xl shadow-2xl p-8">
            <div className="text-center mb-8">
              <TrendingUp className="w-16 h-16 text-purple-600 mx-auto mb-4" />
              <h2 className="text-3xl font-bold text-gray-800">Debate History</h2>
              <p className="text-gray-600 text-sm mt-2">Review past analyses</p>
            </div>

            {history.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No debates analyzed yet!</p>
            ) : (
              <div className="space-y-4">
                {history.map((item, idx) => (
                  <div key={idx} className="bg-gray-50 rounded-lg p-4 border-2 border-gray-200">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className="font-bold text-purple-600">{item.winner}</span>
                        <span className="ml-2 px-2 py-0.5 text-xs rounded-full bg-white/20 text-white">{item.mode || 'petty'}</span>
                      </div>
                      <span className="text-sm text-gray-500">{new Date(item.timestamp).toLocaleDateString()}</span>
                    </div>
                    <div className="text-sm text-gray-600 mb-2">
                      {item.mode === 'petty' ? `${item.nameA} ${item.scores?.[item.nameA] ?? '?'} /10 vs ${item.nameB} ${item.scores?.[item.nameB] ?? '?'} /10` : `${item.nameA} vs ${item.nameB}`}
                    </div>
                    <p className="text-xs text-gray-500 italic">"{item.analysis.substring(0, 100)}..."</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-900 via-purple-800 to-indigo-900 p-6 flex items-center justify-center">
      <div className="w-full max-w-4xl mx-auto py-12 px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="flex justify-center mb-4">
            <Scale className="w-16 h-16 text-yellow-400" />
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">Debate Mate</h1>
          <p className="text-purple-200">Settle disagreements fairly with AI analysis</p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              onClick={() => setMode('petty')}
              className={`px-4 py-2 rounded-full ${mode === 'petty' ? 'bg-white text-purple-700' : 'bg-white/10 text-white'} font-semibold`}
            >
              Petty
            </button>
            <button
              onClick={() => setMode('productive')}
              className={`px-4 py-2 rounded-full ${mode === 'productive' ? 'bg-white text-purple-700' : 'bg-white/10 text-white'} font-semibold`}
            >
              Productive
            </button>
          </div>
          
          {/* Stats Button */}
          {totalDebates > 0 && (
            <div className="flex justify-center gap-4 mt-4">
              <button
                onClick={() => setShowStats(true)}
                className="px-5 py-3 bg-white/20 text-white rounded-full hover:bg-white/30 transition-all flex items-center gap-3 text-sm md:text-base shadow-md"
              >
                <BarChart3 className="w-5 h-5" />
                Stats ({totalDebates})
              </button>
              <button
                onClick={() => setShowHistory(true)}
                className="px-5 py-3 bg-white/20 text-white rounded-full hover:bg-white/30 transition-all flex items-center gap-3 text-sm md:text-base shadow-md"
              >
                <TrendingUp className="w-5 h-5" />
                History
              </button>
            </div>
          )}
        </div>

        {!result ? (
          <div className="bg-white/98 rounded-3xl shadow-2xl p-8 space-y-6">
            {/* Name Inputs */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-2">
                  First Name
                </label>
                <input
                  type="text"
                  value={nameA}
                  onChange={(e) => setNameA(e.target.value)}
                  placeholder="Sarah"
                  className="w-full p-4 text-base border-2 border-purple-200 rounded-lg focus:border-purple-500 focus:ring-4 focus:ring-purple-200 outline-none transition"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-2">
                  Second Name
                </label>
                <input
                  type="text"
                  value={nameB}
                  onChange={(e) => setNameB(e.target.value)}
                  placeholder="John"
                  className="w-full p-4 text-base border-2 border-purple-200 rounded-lg focus:border-purple-500 focus:ring-4 focus:ring-purple-200 outline-none transition"
                />
              </div>
            </div>

            {/* Argument Inputs */}
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                {nameA ? `${nameA}'s Perspective` : "First Person's Perspective"}
              </label>
              <textarea
                value={argumentA}
                onChange={(e) => setArgumentA(e.target.value)}
                placeholder="Enter your perspective here..."
                className="w-full h-40 p-4 text-base border-2 border-purple-200 rounded-lg focus:border-purple-500 focus:ring-4 focus:ring-purple-200 outline-none resize-none transition"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                {nameB ? `${nameB}'s Perspective` : "Second Person's Perspective"}
              </label>
              <textarea
                value={argumentB}
                onChange={(e) => setArgumentB(e.target.value)}
                placeholder="Enter your perspective here..."
                className="w-full h-40 p-4 text-base border-2 border-purple-200 rounded-lg focus:border-purple-500 focus:ring-4 focus:ring-purple-200 outline-none resize-none transition"
              />
            </div>

            {/* Error Message */}
            {error && (
              <div className="flex items-center gap-2 p-4 bg-red-50 border border-red-200 rounded-lg">
                <AlertCircle className="w-5 h-5 text-red-500 flex-shrink-0" />
                <p className="text-red-700 text-sm">{error}</p>
              </div>
            )}

            <div className="flex items-center gap-3">
              <input id="sharePublic" type="checkbox" checked={sharePublic} onChange={(e) => setSharePublic(e.target.checked)} className="w-4 h-4" disabled={mode === 'productive'} />
              <label htmlFor="sharePublic" className="text-sm text-gray-600">
                {mode === 'productive' ? 'Sharing disabled for Productive mode (private by default)' : 'Allow sharing publicly (for Petty mode)'}
              </label>
            </div>

            {/* Analyze Button */}
            <button
              onClick={judgeDebate}
              disabled={loading}
              className="w-full py-5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold text-lg rounded-full hover:from-purple-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all transform hover:scale-105 shadow-2xl flex items-center justify-center gap-3"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-3">
                  <div className="w-5 h-5 border-4 border-white border-t-transparent rounded-full animate-spin" />
                  Analyzing...
                </span>
              ) : (
                '⚖️ Analyze This Debate'
              )}
            </button>
          </div>
        ) : (
          <div className="bg-white/98 rounded-3xl shadow-2xl p-8 space-y-6">
            {/* Result Announcement */}
            <div className="text-center">
              <Trophy className="w-16 h-16 text-yellow-400 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 mb-1">
                {result.winner} made the
              </h2>
              <h3 className="text-3xl font-bold text-purple-600 mb-4">
                stronger argument
              </h3>
              <div className="flex justify-center gap-8 mb-6">
                <div className="text-center">
                  <p className="text-sm text-gray-600">{result.nameA}</p>
                  <p className="text-2xl font-bold text-purple-600">{result.scores[result.nameA]}/10</p>
                </div>
                <div className="text-center">
                  <p className="text-sm text-gray-600">{result.nameB}</p>
                  <p className="text-2xl font-bold text-purple-600">{result.scores[result.nameB]}/10</p>
                </div>
              </div>
            </div>

            {/* Analysis */}
            <div className="bg-purple-50 rounded-lg p-6 border-2 border-purple-200">
              <h3 className="font-bold text-gray-800 mb-3">Analysis:</h3>
              <p className="text-gray-700 leading-relaxed">{result.analysis}</p>
              {result.mode === 'petty' ? (
                <p className="text-sm text-gray-500 mt-3">Mode: Petty — this analysis keeps score and is intended for light-hearted debates.</p>
              ) : (
                <p className="text-sm text-gray-500 mt-3">Mode: Productive — no scoreboard. Focuses on empathy, merits, and suggested compromises.</p>
              )}
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="flex gap-3">
                <button
                  onClick={shareResult}
                  className="flex-1 py-4 bg-gradient-to-r from-green-500 to-emerald-600 text-white font-bold rounded-full hover:from-green-600 hover:to-emerald-700 transition-all flex items-center justify-center gap-3 text-lg shadow-md"
                >
                  <Share2 className="w-5 h-5" />
                  Download Image
                </button>

                {result.mode === 'petty' && sharePublic && (
                  <>
                    <button onClick={tweetShare} className="py-4 px-4 bg-blue-500 text-white rounded-full hover:bg-blue-600 transition-shadow shadow-md">Tweet</button>
                    <button onClick={emailShare} className="py-4 px-4 bg-gray-200 text-gray-800 rounded-full hover:bg-gray-300 transition-shadow">Email</button>
                  </>
                )}
              </div>

              <button
                onClick={reset}
                className="py-4 bg-gray-600 text-white font-bold rounded-full hover:bg-gray-700 transition-all text-lg shadow-md"
              >
                New Debate
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        <div className="text-center mt-8 text-purple-200 text-sm space-y-1">
          <p>For entertainment and self-improvement</p>
          <p className="text-xs">Not a substitute for communication or therapy</p>
        </div>
      </div>
    </div>
  );
}