import Image from "next/image";

type LogoProps = {
  symbolOnly?: boolean;
  className?: string;
  priority?: boolean;
};

/** Exact supplied Fork in D artwork, including its original wordmark. */
export default function Logo({
  symbolOnly = false,
  className = "",
  priority = false,
}: LogoProps) {
  return (
    <span
      className={`logo inline-flex items-center gap-2 leading-none text-primary-dark ${className}`}
    >
      <Image
        className={
          symbolOnly
            ? "logo-symbol size-9 shrink-0 phone:size-8"
            : "logo-horizontal h-9 w-36 object-contain phone:h-8 phone:w-32 narrow:h-[30px] narrow:w-30"
        }
        src={
          symbolOnly
            ? "/brand/damtap-symbol-64.png"
            : "/brand/damtap-logo-horizontal.webp"
        }
        alt="DamTap"
        width={symbolOnly ? 64 : 1868}
        height={symbolOnly ? 64 : 467}
        sizes={symbolOnly ? "22px" : "144px"}
        priority={priority}
      />
    </span>
  );
}
