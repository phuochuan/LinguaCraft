'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock, Target } from 'lucide-react';

type LevelAccess = {
  level: number;
  hskLevel: string;
  unlocked: boolean;
  wordCount: number;
};

type AccessData = {
  levels: LevelAccess[];
  defaultLevel: number;
  classCount: number;
  taughtLessonCount: number;
};

export default function PracticeSetup() {
  const router = useRouter();
  const [duration, setDuration] = useState(10);
  const [level, setLevel] = useState(1);
  const [access, setAccess] = useState<AccessData | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [accessError, setAccessError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetch('/api/practice/start')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? 'Không tải được dữ liệu quiz');
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        setAccess(data);
        setLevel(data.defaultLevel ?? 1);
        setLoadingAccess(false);
      })
      .catch(() => {
        if (cancelled) return;
        setAccessError('Chúng mình chưa thể tải dữ liệu quiz. Bạn tải lại trang giúp chúng mình nhé.');
        setLoadingAccess(false);
      });
    return () => { cancelled = true; };
  }, []);

  const selectedLevel = access?.levels.find((item) => item.level === level);
  const canStart = Boolean(selectedLevel?.unlocked && selectedLevel.wordCount > 0);

  const startPractice = async () => {
    if (!canStart) return;
    setLoading(true);
    try {
      const res = await fetch('/api/practice/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ durationMinutes: duration, level }),
      });
      const data = await res.json();

      if (res.ok && data.sessionId) {
        router.push(`/home/student/quiz/${data.sessionId}`);
      } else {
        alert(data.error ?? 'Không tạo được phiên luyện tập!');
      }
    } catch {
      alert('Có lỗi xảy ra, vui lòng thử lại!');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface-container pb-12">
      <div className="max-w-5xl mx-auto px-6 pt-8">
        <div className="flex justify-between items-center mb-10">
          <div>
            <h1 className="text-3xl font-bold text-on-surface">Quiz cá nhân hóa</h1>
            <p className="text-on-surface-variant">
              Luyện đúng các từ đã học trong lớp bạn đang theo học.
            </p>
          </div>

          <div className="bg-surface-container-lowest px-4 py-2 rounded-xl shadow-sm border border-outline-variant/20 flex items-center gap-2">
            <Target className="w-5 h-5 text-primary" />
            <div>
              <div className="text-sm font-medium text-on-surface">HSK {level}</div>
              <div className="text-xs text-on-surface-variant">
                {selectedLevel?.wordCount ?? 0} từ đã mở
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5">
            <div className="bg-surface-container-lowest rounded-3xl p-8 shadow-sm border border-outline-variant/20">
              <div className="text-center mb-6">
                <div className="inline-block bg-primary/10 text-primary text-xs font-medium px-3 py-1 rounded-full mb-3">
                  CLASS-BASED PRACTICE
                </div>
                <div className="text-8xl mb-4 chinese-text">学</div>
                <div className="text-2xl font-semibold text-on-surface">Theo tiến độ lớp</div>
                <p className="text-on-surface-variant mt-2">
                  Giáo viên đánh dấu bài đã dạy, hệ thống tự mở từ vựng và quiz tương ứng cho học sinh.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-8">
            <div className="bg-surface-container-lowest rounded-3xl p-8 shadow-sm border border-outline-variant/20">
              <h2 className="text-2xl font-bold text-on-surface mb-6">Thiết lập buổi luyện tập</h2>

              <div className="mb-8">
                <label className="block text-sm font-medium text-on-surface-variant mb-3">
                  Trình độ đang mở theo lớp
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                  {(access?.levels ?? []).map((item) => {
                    const disabled = !item.unlocked || item.wordCount === 0;
                    return (
                      <button
                        key={item.level}
                        onClick={() => !disabled && setLevel(item.level)}
                        disabled={disabled}
                        className={`relative py-4 rounded-2xl font-semibold transition-all border ${
                          level === item.level
                            ? 'bg-primary text-on-primary shadow-md scale-105 border-primary'
                            : disabled
                              ? 'bg-surface-container text-on-surface-variant/40 border-outline-variant/10 cursor-not-allowed'
                              : 'bg-surface-container hover:bg-surface-container-high text-on-surface border-outline-variant/10'
                        }`}
                      >
                        <span className="block">HSK {item.level}</span>
                        <span className="block text-xs opacity-70 mt-1">{item.wordCount} từ</span>
                        {disabled && <Lock className="absolute right-3 top-3 w-4 h-4 opacity-50" />}
                      </button>
                    );
                  })}
                </div>

                {loadingAccess && (
                  <p className="text-sm text-on-surface-variant mt-3">Đang kiểm tra lớp học...</p>
                )}
                {accessError && (
                  <p className="text-sm text-error mt-3">{accessError}</p>
                )}
                {!loadingAccess && access && access.taughtLessonCount === 0 && (
                  <p className="text-sm text-on-surface-variant mt-3">
                    Chưa có bài học nào trong lớp được đánh dấu đã dạy, nên mình chưa có từ để luyện nha.
                  </p>
                )}
              </div>

              <div className="mb-8">
                <label className="block text-sm font-medium text-on-surface-variant mb-3">
                  Thời lượng buổi học
                </label>

                <div className="grid grid-cols-3 gap-4">
                  {[5, 10, 15].map((min) => (
                    <button
                      key={min}
                      onClick={() => setDuration(min)}
                      className={`py-6 rounded-2xl font-semibold text-lg transition-all ${
                        duration === min
                          ? 'bg-primary text-on-primary shadow-lg scale-105'
                          : 'bg-surface-container hover:bg-surface-container-high text-on-surface'
                      }`}
                    >
                      {min} phút
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={startPractice}
                disabled={loading || !canStart}
                className="w-full bg-primary hover:brightness-110 disabled:opacity-50 text-on-primary font-semibold py-4 rounded-2xl text-lg flex items-center justify-center gap-3 transition"
              >
                {loading ? 'Đang chuẩn bị...' : canStart ? 'Bắt đầu luyện tập →' : 'Chưa có dữ liệu để luyện'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-surface-container-lowest rounded-2xl p-6 border border-outline-variant/20">
                <div className="text-4xl font-bold text-secondary">{access?.classCount ?? 0}</div>
                <div className="text-sm text-on-surface-variant">lớp đang theo học</div>
              </div>

              <div className="bg-surface-container-lowest rounded-2xl p-6 border border-outline-variant/20">
                <div className="text-4xl font-bold text-primary">{access?.taughtLessonCount ?? 0}</div>
                <div className="text-sm text-on-surface-variant">bài đã mở từ vựng</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
