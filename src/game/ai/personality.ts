import { AI } from '../config/ai-config.ts';

export type PersonalityId = 'balanced' | 'paranoid' | 'careless' | 'experienced' | 'inexperienced' | 'methodical' | 'impulsive';
export type BeliefAssumptions = Readonly<{
  initialPresence: number; presenceRetention: number; evidenceStrength: number;
  missedDetection: number; hearingSpreadScale: number; radioTrust: number;
  outageExplanation: 'uncertain' | 'fault' | 'sabotage';
}>;
export type GuardPolicy = Readonly<{
  investigateThreshold: number; radioThreshold: number;
  patrolPauseTicks: number; investigationPauseTicks: number; searchLookTicks: number;
  lightInspectionTicks: number; replaceBulbAfter: number | null; bulbReplacementTicks: number;
}>;
export type Personality = Readonly<{id: PersonalityId; name: string; description: string; beliefs: BeliefAssumptions; policy: GuardPolicy}>;

export const BALANCED_BELIEFS: BeliefAssumptions = Object.freeze({
  initialPresence: AI.initialPresence, presenceRetention: AI.presenceRetention, evidenceStrength: 1,
  missedDetection: AI.missedDetection, hearingSpreadScale: 1, radioTrust: AI.radioTrust, outageExplanation: 'uncertain',
});
const baselinePolicy: GuardPolicy = {
  investigateThreshold: 0, radioThreshold: AI.radioSuspicionThreshold,
  patrolPauseTicks: AI.patrolPauseTicks, investigationPauseTicks: AI.investigationPauseTicks, searchLookTicks: AI.searchLookTicks,
  lightInspectionTicks: AI.lightInspectionTicks, replaceBulbAfter: null, bulbReplacementTicks: 3,
};
function profile(id: PersonalityId, name: string, description: string, beliefs: Partial<BeliefAssumptions>, policy: Partial<GuardPolicy>): Personality {
  return Object.freeze({id,name,description,beliefs:Object.freeze({...BALANCED_BELIEFS,...beliefs}),policy:Object.freeze({...baselinePolicy,...policy})});
}
export const PERSONALITIES: Readonly<Record<PersonalityId,Personality>> = Object.freeze({
  balanced: profile('balanced','Balanced','The original guard: investigates clues, uses measured radio alerts, and restores lights.',{},{}),
  paranoid: profile('paranoid','Paranoid','Starts suspicious, holds onto uncertain evidence, and interprets repeat outages as sabotage.',
    {initialPresence:.22,presenceRetention:.995,evidenceStrength:1.2,missedDetection:.12,outageExplanation:'sabotage'},
    {investigateThreshold:.1,radioThreshold:.6,patrolPauseTicks:7,investigationPauseTicks:8}),
  careless: profile('careless','Careless','Starts relaxed, discounts ambiguous evidence, and makes short inspections.',
    {initialPresence:.06,presenceRetention:.96,evidenceStrength:.65,missedDetection:.2,hearingSpreadScale:1.5,outageExplanation:'fault'},
    {investigateThreshold:.4,radioThreshold:.9,patrolPauseTicks:2,investigationPauseTicks:2,searchLookTicks:1,lightInspectionTicks:1}),
  experienced: profile('experienced','Experienced','Starts calm, localizes sounds carefully, and checks a faulty bulb before assuming sabotage.',
    {initialPresence:.08,evidenceStrength:.9,missedDetection:.025,hearingSpreadScale:.8,outageExplanation:'fault'},
    {investigateThreshold:.3,radioThreshold:.85,replaceBulbAfter:2,lightInspectionTicks:3}),
  inexperienced: profile('inexperienced','Inexperienced','Starts uneasy, places too much weight on ambiguous reports, and checks uncertain locations slowly.',
    {initialPresence:.16,evidenceStrength:1.1,missedDetection:.15,hearingSpreadScale:1.6,radioTrust:.95},
    {investigateThreshold:.2,radioThreshold:.65,investigationPauseTicks:8,searchLookTicks:4,replaceBulbAfter:2,lightInspectionTicks:4,bulbReplacementTicks:4}),
  methodical: profile('methodical','Methodical','Uses the same evidence model as Impulsive, but requires more suspicion and inspects thoroughly. Replaces repeatedly failing bulbs.',
    {},{investigateThreshold:.35,radioThreshold:.85,patrolPauseTicks:8,investigationPauseTicks:8,searchLookTicks:4,lightInspectionTicks:4,replaceBulbAfter:2}),
  impulsive: profile('impulsive','Impulsive','Uses the same evidence model as Methodical, but investigates and calls earlier, with short stops.',
    {},{investigateThreshold:.1,radioThreshold:.6,patrolPauseTicks:2,investigationPauseTicks:2,searchLookTicks:1,lightInspectionTicks:1}),
});
