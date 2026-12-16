import Link from "next/link";
import Logo from "./Logo";

const footerLinks = [
  "footer-links [&>a]:flex [&>a]:min-h-control [&>a]:items-center",
  "grid content-start justify-items-start gap-1",
  "phone:gap-0 [&>a:hover]:text-primary-dark [&>a:hover]:underline",
  "[&>a:hover]:underline-offset-4",
].join(" ");
const heading = "mb-2 text-label tracking-normal text-text phone:mb-1";

export default function Footer() {
  return (
    <footer
      className={[
        "site-footer page-container mt-10 grid grid-cols-[1.4fr_1fr_1fr]",
        "gap-10 border-t border-border",
        "py-8 text-label text-muted-readable",
        "phone:mt-6 phone:grid-cols-2 phone:gap-x-3 phone:gap-y-5 phone:py-5",
        "phone:text-meta",
      ].join(" ")}
      id="about"
    >
      <div
        className={[
          "footer-intro grid max-w-[32ch] justify-items-start gap-4",
          "phone:col-span-full phone:max-w-none",
          "phone:grid-cols-[minmax(0,1fr)_auto] phone:items-center phone:gap-2",
        ].join(" ")}
      >
        <Link
          href="/"
          className="footer-brand inline-flex [&_img]:h-8 [&_img]:w-32"
          aria-label="DamTap — на главную"
        >
          <Logo />
        </Link>
        <p className="phone:col-span-full phone:row-start-2">
          Еда со скидкой. Больше вкуса, меньше отходов.
        </p>
        <small className="text-caption phone:col-start-2 phone:row-start-1">
          © {new Date().getFullYear()} DamTap
        </small>
      </div>
      <nav
        className={footerLinks}
        aria-label="Покупателям"
      >
        <h2 className={heading}>Покупателям</h2>
        <Link href="/offers">Смотреть предложения</Link>
        <Link href="/offers?favorites=true">Избранное</Link>
        <Link href="/#how-it-works">Как это работает</Link>
      </nav>
      <nav
        className={footerLinks}
        aria-label="О сервисе"
      >
        <h2 className={heading}>О DamTap</h2>
        <Link
          prefetch={false}
          href="/auth/login"
        >
          Войти в аккаунт
        </Link>
        <Link href="/#business">Для заведений</Link>
      </nav>
    </footer>
  );
}
