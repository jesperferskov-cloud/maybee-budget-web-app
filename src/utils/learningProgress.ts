import { LedgerState, WorkspaceDataset } from '../types/budget';

export const REQUIRED_MILESTONES_FOR_BUSINESS = 2;

export interface LearningMilestone {
  id: 'created_personal' | 'income_and_expense' | 'balance_or_scenario';
  completed: boolean;
  labelDa: string;
  labelEn: string;
}

export type BusinessUnlockReason =
  | 'locked'
  | 'practice'
  | 'bypass'
  | 'existing_business';

export interface LearningProgressStatus {
  milestones: LearningMilestone[];
  completedCount: number;
  requiredCount: number;
  remainingCount: number;
  isBusinessUnlocked: boolean;
  /** True when user explicitly selected Experienced (Øvet) or unlocked advanced business modules */
  isExperiencedMode: boolean;
  unlockedReason: BusinessUnlockReason;
}

function hasPersonalIncomeAndExpense(ws: WorkspaceDataset): boolean {
  const hasAnnualIncome = ws.annualPlan.items.some((it) => it.type === 'income');
  const hasAnnualExpense = ws.annualPlan.items.some((it) => it.type === 'expense');
  const hasTxIncome = ws.transactions.some((tx) => tx.type === 'income');
  const hasTxExpense = ws.transactions.some((tx) => tx.type === 'expense');
  return (hasAnnualIncome || hasTxIncome) && (hasAnnualExpense || hasTxExpense);
}

function hasPracticedBalanceOrScenario(
  personalBudgets: WorkspaceDataset[],
  flagTested?: boolean
): boolean {
  if (flagTested) return true;
  return personalBudgets.some((ws) => {
    const hasOpening = Math.abs(ws.annualPlan.openingBalanceDkk) >= 1;
    const hasTransfer = ws.annualPlan.monthlyTransfersDkk.some((v) => v > 0);
    const hasReserve = ws.annualPlan.targetReserveDkk > 0;
    const hasGoal = ws.savingsGoals.length > 0;
    const completedFullWithItems =
      ws.builderViewMode === 'full' &&
      (ws.annualPlan.items.length > 0 || ws.transactions.length > 0);
    return hasOpening || hasTransfer || hasReserve || hasGoal || completedFullWithItems;
  });
}

export function computeLearningProgress(
  state: Pick<
    LedgerState,
    'budgets' | 'experienceLevel' | 'businessUnlockedByBypass' | 'hasTestedScenario'
  >
): LearningProgressStatus {
  const personalBudgets = state.budgets.filter((b) => b.domain === 'private');
  const hasExistingBusinessBudget = state.budgets.some(
    (b) => b.domain === 'business'
  );

  const createdPersonal = personalBudgets.length > 0;
  const incomeAndExpense = personalBudgets.some(hasPersonalIncomeAndExpense);
  const balanceOrScenario = hasPracticedBalanceOrScenario(
    personalBudgets,
    state.hasTestedScenario
  );

  const milestones: LearningMilestone[] = [
    {
      id: 'created_personal',
      completed: createdPersonal,
      labelDa: 'Opret et Privat-budget',
      labelEn: 'Create a Personal budget',
    },
    {
      id: 'income_and_expense',
      completed: incomeAndExpense,
      labelDa: 'Tilføj mindst én indtægt og én udgift',
      labelEn: 'Add at least one income and one expense',
    },
    {
      id: 'balance_or_scenario',
      completed: balanceOrScenario,
      labelDa: 'Afprøv startsaldo, fast overførsel eller et "hvad nu hvis"-tjek',
      labelEn: 'Try a starting balance, monthly transfer, or "what if" check',
    },
  ];

  const completedCount = milestones.filter((m) => m.completed).length;
  const remainingCount = Math.max(0, REQUIRED_MILESTONES_FOR_BUSINESS - completedCount);

  const isExperiencedMode =
    state.experienceLevel === 'experienced' ||
    (state.experienceLevel !== 'beginner' && Boolean(state.businessUnlockedByBypass));

  let unlockedReason: BusinessUnlockReason = 'locked';
  if (isExperiencedMode) {
    unlockedReason = 'bypass';
  } else if (state.experienceLevel === 'beginner') {
    unlockedReason = hasExistingBusinessBudget ? 'existing_business' : 'locked';
  } else if (completedCount >= REQUIRED_MILESTONES_FOR_BUSINESS) {
    unlockedReason = 'practice';
  } else if (hasExistingBusinessBudget) {
    unlockedReason = 'existing_business';
  }

  return {
    milestones,
    completedCount,
    requiredCount: REQUIRED_MILESTONES_FOR_BUSINESS,
    remainingCount,
    isBusinessUnlocked: unlockedReason !== 'locked',
    isExperiencedMode,
    unlockedReason,
  };
}
