import React, { useEffect, useState } from 'react';
import { Award, BookOpen, CheckCircle2, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { EmptyState } from '../components/BrandMark';
import { LANGUAGES } from '../i18n/languages';
import type { LanguageCode, LearningLesson } from '../types';

interface SeekhoSaathiPageProps {
  language: LanguageCode;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
  onDataMutated: () => Promise<void>;
}

interface GeneratedLessonContent {
  title: string;
  overview: string;
  keyPhrases: Array<{ phrase: string; meaning: string; tip: string }>;
  roleplayScenario: {
    setting: string;
    dialogue: Array<{ speaker: string; line: string }>;
  };
  quiz: Array<{
    question: string;
    options: string[];
    correctIndex: number;
    explanation: string;
  }>;
}

const STARTER_TOPICS = [
  { topic: 'Polite Customer Greeting & Price Inquiry', category: 'Customer Interaction' },
  { topic: 'Spoken English for Shopkeepers & Service Staff', category: 'Spoken English' },
  { topic: 'Safe UPI Payments & Avoiding Digital Scams', category: 'Digital Literacy' },
  { topic: 'Job Interview Self-Introduction & Confidence', category: 'Interview Prep' },
  { topic: 'Handling Difficult Customer Complaints Calmly', category: 'Workplace Communication' },
];

export function SeekhoSaathiPage({ language, onToast, onDataMutated }: SeekhoSaathiPageProps) {
  const [lessons, setLessons] = useState<LearningLesson[]>([]);
  const [activeLesson, setActiveLesson] = useState<LearningLesson | null>(null);
  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState('Workplace Communication');
  const [difficulty, setDifficulty] = useState('Beginner');
  const [generating, setGenerating] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});

  const loadLessons = async () => {
    try {
      const res = await fetch('/api/seekho/lessons');
      const data = await res.json();
      setLessons(data.lessons || []);
      if (!activeLesson && data.lessons?.length > 0) {
        setActiveLesson(data.lessons[0]);
      }
    } catch {
      onToast('error', 'Failed to load SeekhoSaathi lessons.');
    }
  };

  useEffect(() => {
    loadLessons();
  }, []);

  const handleGenerate = async (customTopic?: string, customCat?: string) => {
    const t = (customTopic ?? topic).trim();
    const c = customCat ?? category;
    if (!t) {
      onToast('error', 'Enter a skill or topic to generate a lesson.');
      return;
    }
    setGenerating(true);
    setAnswers({});
    try {
      const res = await fetch('/api/seekho/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: t, category: c, language, difficulty }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Lesson generation failed.');
      setTopic('');
      await loadLessons();
      setActiveLesson(data);
      await onDataMutated();
      onToast('success', 'AI-generated practice lesson ready.');
    } catch (err) {
      onToast('error', err instanceof Error ? err.message : 'Unable to generate lesson.');
    } finally {
      setGenerating(false);
    }
  };

  const handleCompleteLesson = async (lesson: LearningLesson, content: GeneratedLessonContent) => {
    let correct = 0;
    const total = content.quiz?.length || 0;
    if (total > 0) {
      content.quiz.forEach((q, idx) => {
        if (answers[idx] === q.correctIndex) correct += 1;
      });
    }
    const score = total > 0 ? Math.round((correct / total) * 100) : 100;

    const res = await fetch(`/api/seekho/lessons/${lesson.id}/complete`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ score }),
    });
    if (res.ok) {
      const updated = await res.json();
      setActiveLesson(updated);
      await loadLessons();
      await onDataMutated();
      onToast('success', `Lesson marked complete (Quiz score: ${score}%).`);
    }
  };

  const speakPhrase = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LANGUAGES[language]?.speechLocale || 'en-IN';
    window.speechSynthesis.speak(u);
  };

  const deleteLesson = async (id: number) => {
    await fetch(`/api/seekho/lessons/${id}`, { method: 'DELETE' });
    if (activeLesson?.id === id) setActiveLesson(null);
    await loadLessons();
    await onDataMutated();
  };

  let parsedContent: GeneratedLessonContent | null = null;
  if (activeLesson) {
    try {
      parsedContent = JSON.parse(activeLesson.content_json) as GeneratedLessonContent;
    } catch {
      parsedContent = null;
    }
  }

  const completedCount = lessons.filter((l) => l.status === 'completed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">SeekhoSaathi</h1>
          <p className="text-sm text-neutral-400">
            Practical workplace communication, spoken English, digital safety, and interview exercises in {LANGUAGES[language].nativeName}
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-neutral-300">
          Completed: {completedCount} / {lessons.length} lessons
        </div>
      </div>

      {/* Generator Card */}
      <div className="rounded-xl border border-[#34252B] bg-[#181316] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-white">Generate Contextual Practice Lesson</h2>
          <span className="text-xs text-neutral-400">
            AI-generated learning material · Informal skill practice (not an official certificate)
          </span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerate();
          }}
          className="grid grid-cols-1 md:grid-cols-4 gap-3"
        >
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="What do you want to practice today?"
            className="md:col-span-2 rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-[#34252B] bg-[#09090B] px-3 py-2 text-sm text-white focus:outline-none focus:border-[#E11D3F]"
          >
            <option>Workplace Communication</option>
            <option>Customer Interaction</option>
            <option>Spoken English</option>
            <option>Digital Literacy</option>
            <option>Interview Prep</option>
          </select>
          <div className="flex gap-2">
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="rounded-lg border border-[#34252B] bg-[#09090B] px-2.5 py-2 text-xs text-white focus:outline-none focus:border-[#E11D3F]"
            >
              <option>Beginner</option>
              <option>Intermediate</option>
            </select>
            <button
              type="submit"
              disabled={generating}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              {generating ? 'Creating...' : 'Create'}
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-neutral-400">Starter scenarios:</span>
          {STARTER_TOPICS.map((s) => (
            <button
              key={s.topic}
              type="button"
              disabled={generating}
              onClick={() => handleGenerate(s.topic, s.category)}
              className="px-2.5 py-1 text-xs rounded border border-[#34252B] bg-[#09090B] hover:border-[#B5122B] text-neutral-300 hover:text-white transition-colors disabled:opacity-50"
            >
              {s.topic}
            </button>
          ))}
        </div>
      </div>

      {/* Saved Lessons + Active Lesson Player */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <aside className="rounded-xl border border-[#34252B] bg-[#181316] p-4 space-y-3">
          <h2 className="text-sm font-semibold text-white">Your Practice Lessons</h2>
          {lessons.length === 0 ? (
            <p className="text-xs text-neutral-400 py-6 text-center">
              No lessons saved yet. Pick a starter scenario above to create your first interactive lesson.
            </p>
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {lessons.map((l) => (
                <div
                  key={l.id}
                  className={`rounded-lg border p-3 transition-colors ${
                    activeLesson?.id === l.id
                      ? 'border-[#E11D3F] bg-[#650D20]/30'
                      : 'border-[#34252B] bg-[#09090B] hover:border-neutral-600'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveLesson(l);
                        setAnswers({});
                      }}
                      className="text-left flex-1 min-w-0"
                    >
                      <div className="text-sm font-medium text-white truncate">{l.title}</div>
                      <div className="text-xs text-neutral-400 mt-0.5">
                        {l.category} · {l.status === 'completed' ? `Completed (${l.score}%)` : 'In Progress'}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteLesson(l.id)}
                      aria-label="Delete lesson"
                      className="text-neutral-500 hover:text-[#E11D3F]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        <section className="lg:col-span-2 rounded-xl border border-[#34252B] bg-[#181316] p-6">
          {!activeLesson || !parsedContent ? (
            <EmptyState
              title="Select or generate a SeekhoSaathi lesson"
              description="Each lesson provides practical phrases with voice playback, a workplace roleplay dialogue, and a short practice quiz."
            />
          ) : (
            <div className="space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#34252B]">
                <div>
                  <div className="text-xs text-neutral-400">
                    AI-Generated Learning Material · {activeLesson.category} · {activeLesson.difficulty}
                  </div>
                  <h2 className="mt-1 text-xl font-bold text-white">{parsedContent.title}</h2>
                  <p className="mt-2 text-sm text-neutral-300 leading-relaxed">{parsedContent.overview}</p>
                </div>
                {activeLesson.status === 'completed' && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                    <Award className="w-4 h-4" /> Completed ({activeLesson.score}%)
                  </span>
                )}
              </div>

              {/* Key Phrases */}
              <div>
                <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#E11D3F]" />
                  Practical Phrases & Meanings
                </h3>
                <div className="space-y-2.5">
                  {(parsedContent.keyPhrases || []).map((kp, i) => (
                    <div key={i} className="rounded-lg border border-[#34252B] bg-[#09090B] p-3.5 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-white">{kp.phrase}</div>
                        <div className="text-xs text-neutral-300 mt-0.5">{kp.meaning}</div>
                        <div className="text-xs text-neutral-500 mt-1">Tip: {kp.tip}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => speakPhrase(kp.phrase)}
                        className="shrink-0 p-2 rounded-lg border border-[#34252B] hover:border-[#E11D3F] text-neutral-300 hover:text-white"
                        aria-label="Speak phrase"
                      >
                        <Volume2 className="w-4 h-4 text-[#E11D3F]" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Roleplay Dialogue */}
              {parsedContent.roleplayScenario && (
                <div>
                  <h3 className="text-sm font-semibold text-white mb-2">Roleplay Scenario</h3>
                  <p className="text-xs text-neutral-400 mb-3">{parsedContent.roleplayScenario.setting}</p>
                  <div className="space-y-2 rounded-lg border border-[#34252B] bg-[#09090B] p-4">
                    {(parsedContent.roleplayScenario.dialogue || []).map((line, i) => (
                      <div key={i} className="flex items-start justify-between gap-3 text-sm">
                        <div>
                          <span className="font-semibold text-[#E11D3F]">{line.speaker}: </span>
                          <span className="text-neutral-200">{line.line}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => speakPhrase(line.line)}
                          className="text-neutral-400 hover:text-white shrink-0"
                          aria-label="Speak dialogue line"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Quick Practice Quiz */}
              {parsedContent.quiz && parsedContent.quiz.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-white mb-3">Quick Check Exercise</h3>
                  <div className="space-y-4">
                    {parsedContent.quiz.map((q, qIdx) => {
                      const picked = answers[qIdx];
                      return (
                        <div key={qIdx} className="rounded-lg border border-[#34252B] bg-[#09090B] p-4 space-y-2.5">
                          <div className="text-sm font-medium text-white">
                            {qIdx + 1}. {q.question}
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt, oIdx) => {
                              const isSelected = picked === oIdx;
                              const isCorrect = oIdx === q.correctIndex;
                              let btnClass = 'border-[#34252B] text-neutral-300 hover:border-neutral-500';
                              if (picked !== undefined) {
                                if (isCorrect) btnClass = 'border-emerald-500 bg-emerald-950/40 text-emerald-200';
                                else if (isSelected) btnClass = 'border-[#E11D3F] bg-[#650D20]/40 text-white';
                              }
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                                  className={`text-left px-3 py-2 rounded-lg border text-xs transition-colors ${btnClass}`}
                                >
                                  {opt}
                                </button>
                              );
                            })}
                          </div>
                          {picked !== undefined && (
                            <p className="text-xs text-neutral-400 pt-1">{q.explanation}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => handleCompleteLesson(activeLesson, parsedContent!)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#E11D3F] hover:bg-[#B5122B] text-white transition-colors"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark Lesson Completed
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
