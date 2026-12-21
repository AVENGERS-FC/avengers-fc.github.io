import { ASSIST4_POS, CLEAN_SHEET_POS, POINTS } from '@/lib/points';
import { posLabel } from '@/lib/constants';
import { Card } from './ui';

const names = (list: string[]) => list.map(p => posLabel(p)).join('، ');

/** شرح نظام النقاط بالتفصيل للاعبين */
export function PointsGuide() {
  const rules: [string, number | string, string][] = [
    ['⚽ هدف', POINTS.goal, 'لكل هدف، مهما كان مركزك'],
    ['🎯 صناعة هدف (وسط وصانع لعب)', POINTS.assistMid, `للمراكز: ${names(ASSIST4_POS)}`],
    ['🎯 صناعة هدف (باقي المراكز)', POINTS.assistOther, 'للمهاجم والأجنحة والدفاع والحارس والارتكاز'],
    ['👕 مشاركة أساسياً', POINTS.appearance, 'إذا بدأت المباراة أساسي (الاحتياط ما ياخذها)'],
    ['🏆 التأهل', POINTS.qualify, 'نقطة لكل لاعبي النادي إذا تأهل الفريق للدور الجاي'],
    ['⭐ لاعب المباراة', POINTS.motm, 'لصاحب أعلى تقييم في المباراة (لو تعادل اثنين ياخذونها الاثنين)'],
    ['🧤 كلين شيت', POINTS.cleanSheet, `إذا ما دخل مرمانا ولا هدف — للمراكز: ${names(CLEAN_SHEET_POS)}`],
    ['🧤 كل 3 تصديات', POINTS.per3Saves, 'للحارس فقط: 3 تصديات = نقطة، 6 = نقطتين… (الباقي ما ينحسب للمباراة الجاية)'],
    ['🥅 تصدي ركلة جزاء', POINTS.penaltySave, 'للحارس عن كل ركلة جزاء يصدّها'],
  ];
  return (
    <div className="stack">
      <Card title="جدول النقاط">
        <div className="table-wrap"><table className="table">
          <thead><tr><th>الإحصاء</th><th className="num">النقاط</th></tr></thead>
          <tbody>{rules.map(([l, p, d]) => (
            <tr key={l}><td><b>{l}</b><div className="muted small">{d}</div></td><td className="num gold"><b style={{ fontSize: 18 }}>{p}</b></td></tr>
          ))}</tbody>
        </table></div>
        <ul className="muted small mt-3" style={{ paddingInlineStart: 18, lineHeight: 2 }}>
          <li><b>ما فيه نقاط للفوز</b> ولا نقاط للدقائق اللي لعبتها.</li>
          <li>التصديات ما تنجمع بين المباريات: 5 تصديات في مباراة = نقطة وحدة بس.</li>
          <li>النقاط تنحسب تلقائياً لما الإدارة تعتمد المباراة، ولو انعادت المباراة للتعديل تنحسب من جديد بدون تكرار.</li>
          <li>أي تعديل يدوي من الإدارة لازم يكون معه سبب، ويطلع لك إشعار فيه.</li>
          <li>النقاط منفصلة عن تقييمك من 10، بس التقييم يحدد مين لاعب المباراة.</li>
        </ul>
      </Card>
      <Card title="أمثلة">
        <div className="list">
          <div className="list-item"><span className="grow"><b>مهاجم أساسي</b> سجل هدفين وصنع هدف<div className="muted small">(2×3) + 2 + 1 أساسي</div></span><b className="gold">9</b></div>
          <div className="list-item"><span className="grow"><b>صانع لعب أساسي</b> صنع هدفين وأعلى تقييم<div className="muted small">(2×4) + 1 أساسي + 3 لاعب المباراة</div></span><b className="gold">12</b></div>
          <div className="list-item"><span className="grow"><b>حارس أساسي</b> كلين شيت و7 تصديات وصد ركلة جزاء<div className="muted small">1 أساسي + 5 كلين شيت + 2 (7÷3) + 5 جزاء</div></span><b className="gold">13</b></div>
          <div className="list-item"><span className="grow"><b>قلب دفاع أساسي</b> والمباراة انتهت 1-0 وتأهلنا<div className="muted small">1 أساسي + 5 كلين شيت + 1 تأهل</div></span><b className="gold">7</b></div>
        </div>
      </Card>
    </div>
  );
}
