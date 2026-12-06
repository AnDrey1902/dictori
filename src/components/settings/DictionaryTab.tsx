import React, { useState } from 'react';
import { CustomWord, UILanguage } from '../../types';
import { Plus, Trash2, BookOpen, Pencil, Check, X } from 'lucide-react';
import { getTranslations } from '../../utils/i18n';
import { Button, EmptyState, Input, TabHeader } from '../common/ui';

interface DictionaryTabProps {
  dictionary: CustomWord[];
  onSave: (dictionary: CustomWord[]) => void;
  uiLanguage?: UILanguage;
}

/** Terms are matched case-insensitively by cleanTextRules and forced to this spelling. */
export const DictionaryTab: React.FC<DictionaryTabProps> = ({ dictionary, onSave, uiLanguage }) => {
  const t = getTranslations(uiLanguage);
  const [word, setWord] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  const exists = (value: string, exceptId?: string) =>
    dictionary.some((d) => d.id !== exceptId && d.word.trim().toLowerCase() === value.trim().toLowerCase());

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const value = word.trim();
    if (!value || exists(value)) return;

    onSave([...dictionary, { id: Date.now().toString(), word: value }]);
    setWord('');
  };

  const startEdit = (item: CustomWord) => {
    setEditingId(item.id);
    setEditDraft(item.word);
  };

  const saveEdit = (id: string) => {
    const value = editDraft.trim();
    if (!value || exists(value, id)) return;
    onSave(dictionary.map((d) => (d.id === id ? { ...d, word: value } : d)));
    setEditingId(null);
  };

  const handleDelete = (id: string) => {
    if (editingId === id) setEditingId(null);
    onSave(dictionary.filter((d) => d.id !== id));
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <TabHeader title={t.dictionaryTitle} subtitle={t.dictionarySubtitle} />

      <form onSubmit={handleAdd} className="p-5 rounded-xl border border-zinc-800 bg-zinc-900/70 space-y-3.5">
        <div>
          <label className="block text-xs font-medium text-zinc-400 mb-1">{t.dictionaryWordLabel}</label>
          <Input
            type="text"
            value={word}
            onChange={(e) => setWord(e.target.value)}
            placeholder={t.dictionaryWordPlaceholder}
            className="font-mono"
          />
        </div>
        <Button type="submit" variant="primary" disabled={!word.trim() || exists(word)}>
          <Plus className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> {t.dictionaryAdd}
        </Button>
      </form>

      <div className="space-y-2.5 max-h-[360px] overflow-y-auto pr-1">
        {dictionary.length === 0 ? (
          <EmptyState icon={BookOpen}>{t.dictionaryEmptyDesc}</EmptyState>
        ) : (
          dictionary.map((item) =>
            editingId === item.id ? (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-indigo-500/70 ring-1 ring-indigo-500/40 bg-zinc-900 flex items-center gap-2"
              >
                <Input
                  type="text"
                  value={editDraft}
                  onChange={(e) => setEditDraft(e.target.value)}
                  className="font-mono"
                />
                <Button variant="secondary" onClick={() => setEditingId(null)}>
                  <X className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> {t.cancelEdit}
                </Button>
                <Button
                  variant="primary"
                  onClick={() => saveEdit(item.id)}
                  disabled={!editDraft.trim() || exists(editDraft, item.id)}
                >
                  <Check className="w-3.5 h-3.5 inline mr-1 -mt-0.5" /> {t.saveChanges}
                </Button>
              </div>
            ) : (
              <div
                key={item.id}
                className="p-3.5 rounded-xl border border-zinc-800 bg-zinc-900/70 flex items-center justify-between group hover:border-zinc-700 transition-all"
              >
                <span className="font-mono text-sm text-zinc-200 break-all">{item.word}</span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => startEdit(item)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-zinc-500 hover:text-indigo-300 hover:bg-zinc-800 transition-all cursor-pointer"
                    title={t.editSnippet}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleDelete(item.id)}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-zinc-800 transition-all cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )
          )
        )}
      </div>
    </div>
  );
};
