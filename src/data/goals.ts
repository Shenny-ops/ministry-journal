import { supabase } from '../lib/supabase'
import type { Goal, GoalChange } from '../lib/goals'
export type { Goal, GoalChange }

/** 每個傳道年度一個目標時數（以開始年份代表，例如 2026 = 2026/09–2027/08） */
export async function getGoal(serviceYear: number): Promise<Goal | null> {
  const { data, error } = await supabase
    .from('service_year_goals')
    .select('goal_hours, include_credit')
    .eq('service_year', serviceYear)
    .maybeSingle()
  if (error) throw error
  return (data as Goal | null) ?? null
}

export async function saveGoal(serviceYear: number, goal: Goal | null): Promise<void> {
  if (goal === null) {
    const { error } = await supabase.from('service_year_goals').delete().eq('service_year', serviceYear)
    if (error) throw error
    return
  }
  const { error } = await supabase
    .from('service_year_goals')
    .upsert({ service_year: serviceYear, ...goal }, { onConflict: 'user_id,service_year' })
  if (error) throw error
}

/** 從某個月開始的每月目標（全部年度） */
export async function listGoalChanges(): Promise<GoalChange[]> {
  const { data, error } = await supabase.from('goal_changes').select('from_month, month_hours, include_credit').order('from_month')
  if (error) throw error
  return ((data ?? []) as { from_month: string; month_hours: number | string; include_credit: boolean }[])
    .map(r => ({ month: r.from_month.slice(0, 7), hours: Number(r.month_hours), include_credit: r.include_credit }))
}
export async function saveGoalChange(c: GoalChange): Promise<void> {
  const { error } = await supabase.from('goal_changes')
    .upsert({ from_month: `${c.month}-01`, month_hours: c.hours, include_credit: c.include_credit }, { onConflict: 'user_id,from_month' })
  if (error) throw error
}
export async function deleteGoalChange(month: string): Promise<void> {
  const { error } = await supabase.from('goal_changes').delete().eq('from_month', `${month}-01`)
  if (error) throw error
}
