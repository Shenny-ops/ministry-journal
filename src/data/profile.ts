import { supabase } from '../lib/supabase'

export async function getDisplayName(): Promise<string> {
  const { data, error } = await supabase.from('profiles').select('display_name').maybeSingle()
  if (error) throw error
  return (data as { display_name: string | null } | null)?.display_name ?? ''
}

export async function saveDisplayName(userId: string, name: string): Promise<void> {
  const { error } = await supabase.from('profiles').update({ display_name: name.trim() || null }).eq('id', userId)
  if (error) throw error
}
