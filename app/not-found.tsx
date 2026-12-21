import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="state" style={{ minHeight: '60dvh' }}>
      <img src="/brand/logo.svg" width={72} height={72} alt="" />
      <h2>الصفحة غير موجودة</h2>
      <Link href="/" className="btn btn-gold">العودة للرئيسية</Link>
    </div>
  );
}
