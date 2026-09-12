const LEVEL_ICONS: Record<string, { icon: string; color: string }> = {
  "Học sinh mới": { icon: "eco", color: "text-green-600" },
  "Đồng": { icon: "workspace_premium", color: "text-amber-700" },
  "Bạc": { icon: "workspace_premium", color: "text-slate-400" },
  "Vàng": { icon: "workspace_premium", color: "text-yellow-500" },
  "Bạch Kim": { icon: "stars", color: "text-cyan-500" },
  "Kim Cương": { icon: "diamond", color: "text-purple-500" },
};

export function LevelIcon({ level, size = 18, className = "" }: {
  level: string;
  size?: number;
  className?: string;
}) {
  const config = LEVEL_ICONS[level] ?? LEVEL_ICONS["Học sinh mới"];

  return (
    <span
      className={`material-symbols-outlined inline-flex flex-shrink-0 items-center justify-center ${config.color} ${className}`}
      style={{ fontSize: size, fontVariationSettings: "'FILL' 1" }}
      title={level}
      aria-label={`Cấp ${level}`}
      role="img"
    >
      {config.icon}
    </span>
  );
}
