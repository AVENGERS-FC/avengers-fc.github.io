'use client';
import { PageHeader } from '@/components/ui';
import { PointsGuide } from '@/components/PointsGuide';

export default function PointsGuidePage() {
  return (
    <div className="stack">
      <PageHeader title="كيف تنحسب النقاط؟" subtitle="نظام النقاط الرسمي للنادي بالتفصيل" />
      <PointsGuide />
    </div>
  );
}
