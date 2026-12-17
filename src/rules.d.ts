// Types for the shared pricing and fee rules in ../src/rules.js (single source of truth).

export const DAY: number
export const FEE: number
export class Fault extends Error { status: number; constructor(code: string, status?: number) }
export function check(condition: unknown, reason?: string, status?: number): asserts condition
export function allocation(total: number, refund?: number): {customer: number, merchant: number, platform: number, item: number, commission: number}
export function calculate(tiers: [number, number][], caps: number[], baseline?: number): {price: number}
