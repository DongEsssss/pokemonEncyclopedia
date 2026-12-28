"use client";

import React, { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { getMovesDetails } from '../services/pokeapi';
import type { PokemonMove } from '../types/pokemon';

interface PokedexSearchProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function PokedexSearch({ isOpen, onClose }: PokedexSearchProps) {
  const { t, i18n } = useTranslation();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = React.useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (isOpen) {
      dialogRef.current?.showModal();
      dialogRef.current?.querySelector('input')?.focus();
    }
  }, [isOpen]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // 1. 먼저 포켓몬 검색 시도
      const term = query.trim().normalize();
      let endpoint = 'pokemon/' + encodeURIComponent(term.toLowerCase().replace(/\s+/g, '-'));
      if (/[\uac00-\ud7a3]/u.test(term)) {
        const { default: names } = await import('../constants/koreanSearch.json');
        endpoint = (names as Record<string, string>)[term] ?? endpoint;
      }
      const response = await fetch(`https://pokeapi.co/api/v2/${endpoint}`);
      if (response.ok && endpoint.startsWith('move/')) {
        setResult({ type: 'move', data: await response.json() });
        return;
      }
      if (!response.ok && response.status !== 404) throw new Error('Search failed');
      if (response.ok) {
        const data = await response.json();
        
        // 종 데이터(한글 이름 등을 위해) 추가 페치
        const moves: PokemonMove[] = data.moves.slice(0, 12);
        const [species, details, { default: koreanNames }] = await Promise.all([
          fetch(data.species.url).then(response => response.json()),
          getMovesDetails(moves.map(({ move }) => move.url)),
          import('../constants/koreanSearch.json'),
        ]);
        const koreanByEndpoint = new Map(Object.entries(koreanNames).map(([name, endpoint]) => [endpoint, name]));
        const moveNames = moves.map(({ move }) => {
          const names = details.find(detail => detail.name === move.name)?.names ?? [];
          const endpoint = new URL(move.url).pathname.replace(/^\/api\/v2\//, '').replace(/\/$/, '');
          const korean = koreanByEndpoint.get(endpoint);
          return { slug: move.name, names: korean ? [...names, { language: { name: 'ko' }, name: korean }] : names };
        });
        setResult({ type: 'pokemon', data, species, moveNames });
      } else {
        // 2. 포켓몬이 없으면 기술 검색 시도
        const moveRes = await fetch(`https://pokeapi.co/api/v2/move/${query.trim().toLowerCase().replace(/\s+/g, '-')}`);
        if (moveRes.ok) {
          const moveData = await moveRes.json();
          setResult({ type: 'move', data: moveData });
        } else {
          setError(t('No results found.'));
        }
      }
    } catch (err) {
      setError(t('Search failed.'));
    } finally {
      setLoading(false);
    }
  };

  const getLocalizedName = (names: any[], fallback = query) => {
    const lang = i18n.language.startsWith('ko') ? 'ko' : i18n.language.startsWith('ja') ? 'ja' : 'en';
    return names.find(n => n.language.name === lang)?.name || names.find(n => n.language.name === 'en')?.name || fallback;
  };

  if (!isOpen) return null;

  const move = result?.type === 'move' ? result.data : null;
  const language = i18n.language.split('-')[0];
  const effect = move?.effect_entries?.find((entry: { language: { name: string } }) =>
    entry.language.name === language
  )?.short_effect;
  const flavor = move?.flavor_text_entries?.findLast((entry: { language: { name: string } }) =>
    entry.language.name === language
  )?.flavor_text;
  const description = (effect || flavor)?.replace(/\s+/g, ' ').trim()
    .replaceAll('$effect_chance', String(move?.effect_chance ?? ''));

  return (
    <dialog ref={dialogRef} onCancel={onClose} aria-label={t('Encyclopedia Search')} className="lab-search-overlay">
      <div className="lab-dialog-backdrop absolute inset-0" onClick={onClose}></div>
      
      <div className="lab-dialog lab-search-dialog relative w-full max-w-2xl flex flex-col">
        
        {/* 헤더 */}
        <div className="lab-dialog-header flex justify-between items-center shrink-0">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center shadow-[0_0_20px_rgba(37,99,235,0.4)]">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
            </div>
            <div>
              <h2 className="text-xl font-mono font-black text-white uppercase tracking-tighter">{t('Encyclopedia Search')}</h2>
            </div>
          </div>
          <button onClick={onClose} aria-label={t('Close')} className="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 text-white/80 hover:text-white transition-colors">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
          </button>
        </div>

        {/* 검색창 */}
        <div className="lab-search-form shrink-0">
          <form onSubmit={handleSearch} className="relative">
            <input aria-label={t('Search by name (Pokemon or Move)...')} 
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('Search by name (Pokemon or Move)...')}
              className="w-full bg-black/40 border-2 border-white/10 rounded-2xl px-6 py-4 font-sans text-lg text-white placeholder:text-slate-300 focus:border-blue-400 transition-all"
            />
            <button 
              type="submit"
              disabled={loading}
              className="lab-search-submit"
            >
              {loading ? t('SEARCHING...') : t('SEARCH')}
            </button>
          </form>
        </div>

        {/* 결과 영역 */}
        <div className="lab-search-results flex-1 overflow-y-auto custom-scrollbar bg-[radial-gradient(circle_at_50%_0%,rgba(59,130,246,0.05),transparent_70%)]">
          {loading && <p role="status" className="py-6 text-center text-sm text-slate-200">{t('Loading Pokédex…')}</p>}
          {!result && !loading && !error && (
            <div className="flex flex-col items-center justify-center text-slate-300 py-6 text-center">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.5"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"></path><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"></path></svg>
              <p className="mt-3 text-sm leading-relaxed">{t('Enter query to begin data retrieval')}</p>
            </div>
          )}

          {error && (
            <div className="flex flex-col items-center py-10">
              <div className="w-16 h-16 bg-red-500/20 rounded-full flex items-center justify-center mb-4">
                <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#ef4444" strokeWidth="2.5"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
              </div>
              <p className="text-red-200 text-sm text-center">{error}</p>
            </div>
          )}

          {result?.type === 'pokemon' && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="flex flex-col items-center sm:flex-row sm:items-start gap-4">
                <div className="relative shrink-0">
                  <div className="absolute inset-0 bg-blue-500/20 blur-2xl rounded-full"></div>
                  <img 
                    src={result.data.sprites.other['official-artwork'].front_default} 
                    className="w-32 h-32 sm:w-48 sm:h-48 relative z-10"
                    alt={result.data.name}
                  />
                </div>
                <div className="flex-1 w-full">
                  <div className="flex items-center gap-3 mb-2">
                    <span className="font-mono text-blue-300 font-black">#{result.data.id.toString().padStart(3, '0')}</span>
                    <h3 className="text-2xl sm:text-3xl break-words font-sans font-black text-white uppercase">{getLocalizedName(result.species.names)}</h3>
                  </div>
                  <div className="flex gap-2 mb-6">
                    {result.data.types.map((t: any) => (
                      <span key={t.type.name} className="px-3 py-1 bg-white/5 border border-white/10 rounded-full text-[10px] font-mono text-white/60 uppercase tracking-widest">
                        {t.type.name}
                      </span>
                    ))}
                  </div>
                  
                  <div className="grid grid-cols-2 gap-4 mb-8">
                    {result.data.stats.map((s: any) => (
                      <div key={s.stat.name} className="bg-white/5 p-4 rounded-2xl border border-white/5">
                        <p className="text-xs text-slate-300 mb-1">{t(s.stat.name)}</p>
                        <div className="flex items-baseline gap-2">
                          <span className="text-xl font-mono font-bold text-white">{s.base_stat}</span>
                          <div className="flex-1 h-1 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500" style={{ width: `${(s.base_stat / 255) * 100}%` }}></div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-8 border-t border-white/5 pt-8">
                <h4 className="text-xs font-mono font-black text-blue-400 uppercase tracking-[0.4em] mb-4">{t('Move Capability')}</h4>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {result.moveNames.map((m: { slug: string; names: { language: { name: string }; name: string }[] }) => (
                    <div key={m.slug} className="bg-black/40 border border-white/5 px-4 py-2 rounded-lg font-mono text-xs text-slate-200 break-words">
                      {getLocalizedName(m.names, m.slug.replaceAll('-', ' '))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {result?.type === 'move' && (
            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
              <div className="bg-blue-600/10 border-2 border-blue-600/20 p-3 sm:p-6 rounded-[2rem] relative overflow-hidden mb-8">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-12 h-12 bg-blue-600 rounded-2xl flex items-center justify-center">
                    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path></svg>
                  </div>
                  <div>
                    <h3 className="text-2xl sm:text-3xl break-words font-sans font-black text-white uppercase tracking-tighter">{getLocalizedName(result.data.names)}</h3>
                    <span className="text-[10px] font-sans text-blue-400/60 uppercase tracking-[0.3em]">{t('{{type}} Type', { type: t('moveType.' + result.data.type.name, { defaultValue: String(result.data.type.name) }) })}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="bg-black/40 px-1 py-3 rounded-xl border border-white/5 text-center">
                    <p className="text-xs text-slate-300 mb-1">{t('Power')}</p>
                    <span className="text-xl font-mono font-bold text-white">{result.data.power || '--'}</span>
                  </div>
                  <div className="bg-black/40 px-1 py-3 rounded-xl border border-white/5 text-center">
                    <p className="text-xs text-slate-300 mb-1">{t('Accuracy')}</p>
                    <span className="text-xl font-mono font-bold text-white">{result.data.accuracy || '--'}%</span>
                  </div>
                  <div className="bg-black/40 px-1 py-3 rounded-xl border border-white/5 text-center">
                    <p className="text-xs text-slate-300 mb-1">PP</p>
                    <span className="text-xl font-mono font-bold text-white">{result.data.pp || '--'}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white/5 border border-white/10 p-6 rounded-2xl">
                <h4 className="text-[10px] font-mono font-black text-blue-400 uppercase tracking-[0.4em] mb-4">{t('Effect Description')}</h4>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {description || t('No description available.')}
                </p>
              </div>
            </div>
          )}
        </div>

      </div>
    </dialog>
  );
}
