import { RotateCcw, Languages } from 'lucide-react';
import { UI_TEXT } from '../data/translations';
import type { Lang, ModuleId } from '../types/studio';

interface TopNavProps {
  lang: Lang;
  activeModule: ModuleId;
  onSelectModule: (module: ModuleId) => void;
  onToggleLang: () => void;
  onReset: () => void;
}

export function TopNav({
  lang,
  activeModule,
  onSelectModule,
  onToggleLang,
  onReset,
}: TopNavProps) {
  const tabs: { id: ModuleId; label: string; shortLabel: string }[] = [
    { id: 1, label: UI_TEXT.tabs.m1[lang], shortLabel: UI_TEXT.tabs.m1Short[lang] },
    { id: 2, label: UI_TEXT.tabs.m2[lang], shortLabel: UI_TEXT.tabs.m2Short[lang] },
    { id: 3, label: UI_TEXT.tabs.m3[lang], shortLabel: UI_TEXT.tabs.m3Short[lang] },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-sky-200 shadow-xs">
      <div className="w-full px-3 py-2 flex flex-wrap items-center justify-between gap-2.5">
        {/* Left: Dynamic Studio Title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="5" r="2.5" />
              <line x1="12" y1="7.5" x2="12" y2="15" />
              <circle cx="12" cy="18" r="3" fill="currentColor" fillOpacity="0.25" />
              <path d="M5 17a9 9 0 0 0 14 0" strokeDasharray="2 2" />
            </svg>
          </div>
          <h1 className="text-[15px] sm:text-base font-extrabold tracking-tight text-slate-950 truncate">
            {UI_TEXT.studioTitle[lang]}
          </h1>
        </div>

        {/* Center: 3 Interactive Lab Mode Tabs (Pill Navigation) */}
        <nav
          aria-label="Simulation Modules"
          className="order-3 xl:order-2 w-full xl:w-auto flex items-center gap-1 p-1 bg-sky-100/80 border border-sky-200 rounded-full overflow-x-auto"
        >
          {tabs.map((tab) => {
            const isActive = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectModule(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs sm:text-[13px] font-bold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                  isActive
                    ? 'bg-sky-700 text-white shadow-xs'
                    : 'text-slate-800 hover:bg-white/80 hover:text-sky-900'
                }`}
              >
                <span className="hidden 2xl:inline">{tab.label}</span>
                <span className="2xl:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Language Switcher, Reset Button & Required Red Institution Badge */}
        <div className="order-2 xl:order-3 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleLang}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-sky-50 hover:bg-sky-100 text-slate-900 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
            title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
          >
            <Languages className="w-3.5 h-3.5 text-sky-700" aria-hidden="true" />
            <span>{lang === 'bn' ? 'বাংলা / EN' : 'English / বাংলা'}</span>
          </button>

          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-50 text-slate-900 border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
            <span>{UI_TEXT.common.reset[lang]}</span>
          </button>

          <span className="bg-rose-50 border border-rose-300 text-rose-600 font-extrabold px-3 py-1 rounded-full text-sm whitespace-nowrap shrink-0">
            উদ্ভাস
          </span>
        </div>
      </div>
    </header>
  );
}
