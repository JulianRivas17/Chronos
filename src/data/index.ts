import type { Repository } from './repository'
import { supabaseRepository } from './supabaseRepository'

/** The single place that decides which backend the app uses. */
export const repository: Repository = supabaseRepository
