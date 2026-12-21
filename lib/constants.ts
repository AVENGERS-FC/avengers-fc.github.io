export const POSITIONS = [
  ['GK', 'حارس مرمى'], ['CB', 'قلب دفاع'], ['LB', 'ظهير أيسر'], ['RB', 'ظهير أيمن'],
  ['CDM', 'وسط دفاعي'], ['CM', 'وسط'], ['CAM', 'صانع ألعاب'], ['LM', 'وسط أيسر'], ['RM', 'وسط أيمن'],
  ['LW', 'جناح أيسر'], ['RW', 'جناح أيمن'], ['ST', 'مهاجم'], ['CF', 'مهاجم ثانٍ'],
] as const;
export const posLabel = (p?: string | null) => (p ? POSITIONS.find(x => x[0] === p)?.[1] ?? p : '—');

export const MATCH_TYPES: Record<string, string> = {
  friendly: 'ودية', league: 'دوري', tournament: 'بطولة', cup: 'كأس', scrim: 'تدريبية',
};
export const MATCH_STATUS: Record<string, string> = {
  upcoming: 'قادمة', live: 'جارية', completed: 'مكتملة', cancelled: 'ملغاة',
};
export const POINTS_KIND: Record<string, string> = {
  goal: 'أهداف', assist: 'صناعة', appearance: 'مشاركة أساسياً', qualify: 'تأهل', motm: 'لاعب المباراة',
  clean_sheet: 'كلين شيت', saves: 'تصديات', penalty_save: 'تصدي ركلة جزاء', adjustment: 'تعديل إداري',
  tackle: 'افتكاكات (النظام القديم)', pass: 'تمريرات (النظام القديم)', mvp1: 'أفضل لاعب (النظام القديم)', mvp2: 'ثاني أفضل (النظام القديم)', mvp3: 'ثالث أفضل (النظام القديم)',
};
export const AWARD_CATEGORIES: Record<string, string> = {
  best_player: 'أفضل لاعب في الموسم', top_scorer: 'هدّاف الموسم', best_playmaker: 'أفضل صانع لعب',
  best_defender: 'أفضل مدافع', best_goalkeeper: 'أفضل حارس', most_improved: 'اللاعب الأكثر تطوراً',
  most_appearances: 'الأكثر مشاركة',
};
export const STRENGTHS = ['التمرير', 'الدفاع', 'التمركز', 'الإنهاء', 'المراوغة', 'الرؤية', 'التصديات', 'القيادة', 'السرعة'];
export const ROLE_LABEL: Record<string, string> = { super_admin: 'Super Admin', admin: 'إداري', player: 'لاعب' };

export const FORMATIONS: Record<string, [string, number, number][]> = {
  // [label, x%, y%]  — y: 0 هجوم، 100 مرمى
  '4-3-3': [['GK',50,92],['LB',15,72],['CB',38,76],['CB',62,76],['RB',85,72],['CM',28,50],['CM',50,55],['CM',72,50],['LW',18,24],['ST',50,16],['RW',82,24]],
  '4-4-2': [['GK',50,92],['LB',15,72],['CB',38,76],['CB',62,76],['RB',85,72],['LM',15,46],['CM',38,52],['CM',62,52],['RM',85,46],['ST',38,18],['ST',62,18]],
  '4-2-3-1': [['GK',50,92],['LB',15,72],['CB',38,76],['CB',62,76],['RB',85,72],['CDM',36,58],['CDM',64,58],['LM',18,36],['CAM',50,38],['RM',82,36],['ST',50,15]],
  '3-5-2': [['GK',50,92],['CB',28,76],['CB',50,78],['CB',72,76],['LM',12,48],['CDM',38,58],['CAM',50,40],['CDM',62,58],['RM',88,48],['ST',38,18],['ST',62,18]],
  '5-2-1-2': [['GK',50,92],['LB',10,64],['CB',30,76],['CB',50,78],['CB',70,76],['RB',90,64],['CM',36,52],['CM',64,52],['CAM',50,36],['ST',38,17],['ST',62,17]],
  '4-1-2-1-2': [['GK',50,92],['LB',15,72],['CB',38,76],['CB',62,76],['RB',85,72],['CDM',50,60],['CM',28,48],['CM',72,48],['CAM',50,34],['ST',38,16],['ST',62,16]],
};
