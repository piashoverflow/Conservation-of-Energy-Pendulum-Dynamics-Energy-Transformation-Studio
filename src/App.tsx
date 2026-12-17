import { useCallback, useEffect, useState } from 'react';
import { TopNav } from './components/TopNav';
import { Module1FreeFall } from './components/Module1FreeFall';
import { Module2Pendulum } from './components/Module2Pendulum';
import { Module3EnergyChains } from './components/Module3EnergyChains';
import type { Lang, ModuleId } from './types/studio';

export default function App() {
  const [lang, setLang] = useState<Lang>('bn');
  const [activeModule, setActiveModule] = useState<ModuleId>(1);
  const [resetSignal, setResetSignal] = useState<number>(0);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => (prev === 'bn' ? 'en' : 'bn'));
  }, []);

  const handleReset = useCallback(() => {
    setResetSignal((n) => n + 1);
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-sky-50 via-sky-50/70 to-slate-50 text-slate-950 flex flex-col">
      <TopNav
        lang={lang}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        onToggleLang={handleToggleLang}
        onReset={handleReset}
      />

      <main className="flex-1 w-full flex flex-col px-2 py-2.5">
        {activeModule === 1 && <Module1FreeFall lang={lang} resetSignal={resetSignal} />}
        {activeModule === 2 && <Module2Pendulum lang={lang} resetSignal={resetSignal} />}
        {activeModule === 3 && <Module3EnergyChains lang={lang} resetSignal={resetSignal} />}
      </main>
    </div>
  );
}
