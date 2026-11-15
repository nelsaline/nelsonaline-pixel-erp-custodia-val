import React, { createContext, useContext, useState } from 'react';

interface CompetenciaContextType {
  competenciaAtual: string;
  competenciaAtiva: string;
  setCompetenciaAtual: (comp: string) => void;
  setCompetenciaAtiva: (comp: string) => void;
  sincronizarCompetenciaUnidade: (filialId: string, datasAtividade: string[]) => void;
}

const CompetenciaContext = createContext<CompetenciaContextType>({
  competenciaAtual: '2026-11',
  competenciaAtiva: '2026-11',
  setCompetenciaAtual: () => {},
  setCompetenciaAtiva: () => {},
  sincronizarCompetenciaUnidade: () => {},
});

export const CompetenciaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [competenciaAtual, setCompetenciaAtual] = useState<string>('2026-11');

  const sincronizarCompetenciaUnidade = (_filialId: string, datasAtividade: string[]) => {
    if (datasAtividade.length > 0) {
      const sorted = [...datasAtividade].sort().reverse();
      const latest = sorted[0].substring(0, 7);
      if (latest && latest >= '2026-11') setCompetenciaAtual(latest);
    }
  };

  return (
    <CompetenciaContext.Provider
      value={{
        competenciaAtual,
        competenciaAtiva: competenciaAtual,
        setCompetenciaAtual,
        setCompetenciaAtiva: setCompetenciaAtual,
        sincronizarCompetenciaUnidade
      }}
    >
      {children}
    </CompetenciaContext.Provider>
  );
};

export const useCompetencia = () => {
  return useContext(CompetenciaContext);
};
