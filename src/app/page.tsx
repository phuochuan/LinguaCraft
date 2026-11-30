import Link from "next/link";

const languages = ["Tiếng Trung", "Tiếng Anh", "Tiếng Nhật", "Tiếng Hàn", "Tiếng Pháp", "Tiếng Đức", "Tiếng Tây Ban Nha", "Tiếng Việt"];

const capabilities = [
  { icon: "corporate_fare", title: "Nhiều centre, một nền tảng", description: "Mỗi trung tâm hoặc giáo viên độc lập có workspace, chủ sở hữu và cấu hình ngôn ngữ riêng." },
  { icon: "school", title: "Dạy học có tổ chức", description: "Quản lý lớp, khoá học, bài tập và tiến độ học viên trong một quy trình dễ theo dõi." },
  { icon: "translate", title: "Đa ngôn ngữ", description: "Chọn các ngôn ngữ giảng dạy cho từng centre. Nội dung học tập chuyên biệt được phát triển theo từng ngôn ngữ." },
  { icon: "verified_user", title: "Quản trị rõ quyền", description: "Platform Owner quản lý hệ thống; owner centre nhận lời mời và chỉ truy cập workspace của mình." },
];

function Icon({ name, className = "" }: { name: string; className?: string }) {
  return <span aria-hidden="true" className={`material-symbols-outlined ${className}`}>{name}</span>;
}

function Brand() {
  return <span className="inline-flex items-center gap-2.5 font-extrabold tracking-tight"><span className="flex size-9 items-center justify-center rounded-xl bg-primary text-lg text-on-primary">L</span><span>Lingua<span className="text-primary">Craft</span></span></span>;
}

export default function HomePage() {
  return <div className="min-h-screen bg-surface text-on-surface">
    <header className="sticky top-0 z-30 border-b border-outline-variant/20 bg-surface/95 backdrop-blur">
      <nav aria-label="Điều hướng chính" className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-8">
        <Link href="/" aria-label="LinguaCraft - Trang chủ" className="text-lg"><Brand /></Link>
        <div className="flex items-center gap-3 sm:gap-6">
          <Link href="#giaiphap" className="hidden text-sm font-semibold text-on-surface-variant hover:text-primary sm:inline">Giải pháp</Link>
          <Link href="#ngonngu" className="hidden text-sm font-semibold text-on-surface-variant hover:text-primary sm:inline">Ngôn ngữ</Link>
          <Link href="/centres" className="text-sm font-semibold text-on-surface-variant hover:text-primary">Centre của tôi</Link>
          <Link href="/login" className="inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-bold text-on-primary hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">Đăng nhập</Link>
        </div>
      </nav>
    </header>

    <main>
      <section className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_.95fr] lg:py-24">
        <div>
          <p className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary-container/50 px-4 py-2 text-xs font-bold uppercase tracking-widest text-on-primary-container"><Icon name="language" className="text-base" /> Nền tảng ngoại ngữ</p>
          <h1 className="mt-7 max-w-3xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Một không gian để <span className="text-primary">dạy và học</span> nhiều ngôn ngữ.</h1>
          <p className="mt-6 max-w-xl text-lg leading-relaxed text-on-surface-variant">LinguaCraft kết nối giáo viên độc lập, trung tâm ngoại ngữ và học viên. Mỗi centre có không gian riêng; Platform Owner theo dõi và điều hành toàn hệ thống.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/centres" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-bold text-on-primary shadow-sm hover:brightness-110">Mở centre của tôi <Icon name="arrow_forward" className="text-lg" /></Link>
            <Link href="#giaiphap" className="inline-flex min-h-12 items-center rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-6 text-sm font-bold hover:bg-surface-container">Khám phá giải pháp</Link>
          </div>
          <p className="mt-5 text-sm text-on-surface-variant">Dành cho Personal Centre và Organization · Học viên vẫn có không gian học độc lập</p>
        </div>
        <div className="rounded-[2rem] bg-on-surface p-4 shadow-2xl sm:p-6" aria-label="Minh họa không gian quản lý LinguaCraft">
          <div className="rounded-2xl bg-surface-container-lowest p-5 sm:p-7">
            <div className="flex items-center justify-between gap-3 border-b border-outline-variant/20 pb-5"><Brand /><span className="rounded-full bg-secondary-container px-3 py-1 text-xs font-bold text-on-secondary-container">Workspace</span></div>
            <p className="mt-6 text-xs font-bold uppercase tracking-widest text-primary">Tổng quan centre</p>
            <h2 className="mt-2 text-2xl font-extrabold">Học tập theo cách của bạn</h2>
            <p className="mt-2 text-sm text-on-surface-variant">Chọn centre, ngôn ngữ và công việc cần làm hôm nay.</p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {[{ icon: "groups", name: "Organization", detail: "Nhiều giáo viên, một đội ngũ" }, { icon: "person", name: "Personal Centre", detail: "Không gian của giáo viên độc lập" }, { icon: "menu_book", name: "Khoá học", detail: "Chương, bài học, bài tập" }, { icon: "monitoring", name: "Tiến độ", detail: "Theo dõi hành trình học viên" }].map((item) => <div key={item.name} className="rounded-xl border border-outline-variant/20 bg-surface-container-low p-4"><Icon name={item.icon} className="text-2xl text-primary" /><p className="mt-3 font-bold">{item.name}</p><p className="mt-1 text-xs text-on-surface-variant">{item.detail}</p></div>)}
            </div>
          </div>
        </div>
      </section>

      <section id="giaiphap" className="bg-surface-container-low px-5 py-16 sm:px-8 lg:py-20"><div className="mx-auto max-w-7xl"><p className="text-xs font-bold uppercase tracking-widest text-primary">Giải pháp LinguaCraft</p><h2 className="mt-3 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">Một nền tảng, nhiều cách vận hành</h2><p className="mt-3 max-w-2xl text-on-surface-variant">Cấu trúc sản phẩm tách quyền điều hành nền tảng, quản lý centre và trải nghiệm học viên.</p><div className="mt-9 grid gap-4 md:grid-cols-2 xl:grid-cols-4">{capabilities.map((item) => <article key={item.title} className="rounded-2xl border border-outline-variant/20 bg-surface-container-lowest p-6"><span className="inline-flex size-12 items-center justify-center rounded-xl bg-primary-container text-primary"><Icon name={item.icon} /></span><h3 className="mt-5 text-lg font-bold">{item.title}</h3><p className="mt-2 text-sm leading-6 text-on-surface-variant">{item.description}</p></article>)}</div></div></section>

      <section id="ngonngu" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 lg:py-20"><div className="grid gap-8 lg:grid-cols-[.85fr_1.15fr] lg:items-center"><div><p className="text-xs font-bold uppercase tracking-widest text-primary">Ngôn ngữ giảng dạy</p><h2 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">Mỗi centre chọn ngôn ngữ phù hợp.</h2><p className="mt-4 leading-7 text-on-surface-variant">Một centre có thể dạy nhiều ngôn ngữ. Tính năng luyện thi và nội dung chuyên sâu sẽ được áp dụng theo đúng ngôn ngữ, thay vì dùng chung một chuẩn đánh giá.</p></div><ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">{languages.map((language) => <li key={language} className="flex min-h-20 items-center gap-2 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest px-4 font-semibold shadow-sm"><Icon name="translate" className="text-xl text-primary" />{language}</li>)}</ul></div></section>

      <section className="bg-on-surface px-5 py-16 text-white sm:px-8"><div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-6"><div><h2 className="text-3xl font-extrabold">Tiếp tục trong LinguaCraft</h2><p className="mt-3 max-w-xl text-white/70">Đăng nhập để xem centre đã được mời hoặc tiếp tục lộ trình học tập của bạn.</p></div><Link href="/login" className="inline-flex min-h-12 items-center rounded-xl bg-white px-6 text-sm font-bold text-on-surface hover:bg-surface-container">Đăng nhập</Link></div></section>
    </main>
    <footer className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-7 text-sm text-on-surface-variant sm:px-8"><span>© {new Date().getFullYear()} LinguaCraft</span><div className="flex gap-5"><Link href="/centres" className="hover:text-primary">Centre của tôi</Link><Link href="/privacy" className="hover:text-primary">Quyền riêng tư</Link><Link href="/terms" className="hover:text-primary">Điều khoản</Link></div></footer>
  </div>;
}
