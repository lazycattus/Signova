import { useRef, useState } from 'react'
import { useBoard } from '../store.ts'
import { insertWord, wordSuggestions } from '../lib/text.ts'
import { Icon } from './Icon.tsx'
import { btnAlt, btnPrimary, note, useT } from './ui.tsx'

const panel = 'grid gap-3 rounded-[20px] border border-line bg-surface px-[18px] py-4 shadow-[var(--sh-sm)]'
const row = 'flex flex-wrap items-center gap-2.5'
const clip = (s: string) => s.slice(0, 18) + (s.length > 18 ? '…' : '')

export function TypePanel() {
  const lang = useBoard(s => s.lang)
  const t = useT()
  const [text, setText] = useState('')
  const ta = useRef<HTMLTextAreaElement>(null)

  const read = () => {
    const v = text.trim()
    if (!v) useBoard.getState().showToast({ en: 'Type something first.', bm: 'Taip sesuatu dahulu.' }, 'kbd')
    return v
  }
  const speakNow = () => {
    const v = read()
    if (!v) return
    const { speak, logEvent } = useBoard.getState()
    speak(v)
    logEvent('message', { en: v, bm: v }, 'Typed')
  }
  const addToMessage = () => {
    const v = read()
    if (!v) return
    useBoard.getState().addItem({ kind: 'typed', say: { en: v, bm: v }, short: { en: 'Typed: ' + clip(v), bm: 'Ditaip: ' + clip(v) } }, 'Typed')
    setText('')
  }

  return (
    <div className={panel}>
      <label htmlFor="typed"><b className="text-[17px]">{t('Type your message', 'Taip mesej anda')}</b> <span className={note}>{t('Spoken word for word. Marked as typed in the staff record.', 'Disebut perkataan demi perkataan. Ditanda sebagai ditaip dalam rekod staf.')}</span></label>
      <textarea
        id="typed"
        ref={ta}
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={lang === 'en' ? 'Type here…' : 'Taip di sini…'}
        className="min-h-[118px] w-full resize-y rounded-[14px] border border-line-2 bg-surface-2 p-3.5 text-[24px] text-ink transition-[border-color,box-shadow] duration-200 placeholder:text-muted focus:border-brand-ink focus:shadow-[0_0_0_4px_var(--brand-soft)] focus:outline-none"
      />
      <div className={row}>
        {wordSuggestions(text).map(w => (
          <button key={w} onClick={() => { setText(insertWord(text, w)); ta.current?.focus() }} className="min-h-11 rounded-full border border-line bg-surface px-4 py-2 font-bold transition-[border-color] duration-200 hover:border-brand-ink">{w}</button>
        ))}
        <span className={note}>{t('Word suggestions', 'Cadangan perkataan')}</span>
      </div>
      <div className={row}>
        <button className={btnPrimary} onClick={addToMessage}><Icon name="plus" className="size-[19px]" />{t('Add to message', 'Tambah ke mesej')}</button>
        <button className={btnAlt} onClick={speakNow}><Icon name="vol" className="size-[19px]" />{t('Speak typed text', 'Sebut teks ditaip')}</button>
      </div>
    </div>
  )
}
