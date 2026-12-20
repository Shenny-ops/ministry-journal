import { Field, inputCls, areaCls } from './Field'

export interface VisitDraft { discussion: string; scripture: string; reaction: string; qualities: string; plan: string }
export const emptyVisit: VisitDraft = { discussion: '', scripture: '', reaction: '', qualities: '', plan: '' }

/** 探訪的共同欄位：新增續訪（第一次拜訪）和探訪紀錄都用這一組 */
export function VisitFields({ value: v, onChange }: { value: VisitDraft; onChange: (v: VisitDraft) => void }) {
  const set = (k: keyof VisitDraft) => (e: { target: { value: string } }) => onChange({ ...v, [k]: e.target.value })
  return (
    <>
      <Field label="談了什麼"><textarea value={v.discussion} onChange={set('discussion')} maxLength={2000} rows={2} placeholder="例如：談到家庭幸福的祕訣" className={areaCls} /></Field>
      <Field label="分享的經文"><input value={v.scripture} onChange={set('scripture')} maxLength={200} placeholder="例如：詩篇 37:29" className={inputCls} /></Field>
      <Field label="對方的反應、感興趣的主題"><textarea value={v.reaction} onChange={set('reaction')} maxLength={1000} rows={2} className={areaCls} /></Field>
      <label className="block rounded-xl border border-[#E4CF9C] bg-[#FBF5E6] p-3">
        <span className="mb-1 flex items-baseline justify-between text-sm font-medium text-[#8A6A22]">觀察到對方的美好特質<span className="rounded-full bg-[#F5ECD6] px-2 text-xs">重要</span></span>
        <input value={v.qualities} onChange={set('qualities')} maxLength={200} placeholder="例如：謙虛、愛家人、喜歡學習" className={inputCls} />
        <span className="mt-1 block text-xs text-muted">會小小的顯示在名字後面；好幾個可以用「、」分開</span>
      </label>
      <Field label="下次計畫"><textarea value={v.plan} onChange={set('plan')} maxLength={1000} rows={2} placeholder="例如：帶〈家庭幸福〉手冊" className={areaCls} /></Field>
    </>
  )
}
