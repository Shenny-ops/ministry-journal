import { supabase } from '../lib/supabase'

/** 每個傳道年度一個目標時數（以開始年份代表，例如 2026 = 2026/09–2027/08） */
export interface Goal { goal_hours: number; include_credit: boolean }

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
