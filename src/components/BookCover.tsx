import { useState } from 'react';
import type { CompiledBook } from '@/types/folio';

interface BookCoverProps {
  book: CompiledBook;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'w-9 h-12 rounded-[14px]',
  sm: 'w-11 h-[60px] rounded-[12px]',
  md: 'w-full aspect-[2/3] rounded-[14px]',
  lg: 'w-24 h-36 rounded-[14px]',
};

export function BookCover({ book, size = 'md', className = '' }: BookCoverProps) {
  const { palette, coverImageDataUrl, title, author, genre } = book;
  const [imgFailed, setImgFailed] = useState(false);
  const isMini = size === 'xs' || size === 'sm';
  const showCoverImage = Boolean(coverImageDataUrl && !imgFailed);

  return (
    <div
      className={`relative overflow-hidden select-none shrink-0 ${
        isMini ? 'shadow-[0_4px_12px_rgba(0,0,0,0.18)]' : 'shadow-[0_8px_24px_rgba(0,0,0,0.2)]'
      } ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: palette.coverBg,
        color: palette.coverInk,
      }}
    >
      {showCoverImage ? (
        <img
          src={coverImageDataUrl}
          alt={title}
          className="w-full h-full object-cover object-center block"
          style={{
            imageOrientation: 'from-image',
            transform: 'none',
          }}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      ) : isMini ? (
        /* Clean minimalist editorial cover gradient + subtle accent bar (no tiny unreadable wrapped text) */
        <div
          className="w-full h-full flex flex-col justify-between p-2 relative"
          style={{
            backgroundImage: `linear-gradient(155deg, hsla(${palette.accentHue}, 44%, 44%, 0.42) 0%, ${palette.coverBg} 72%)`,
          }}
        >
          <span
            className="w-2.5 h-[2px] rounded-full opacity-90"
            style={{ backgroundColor: palette.accentHex }}
          />
          <div className="space-y-1 opacity-75">
            <span
              className="block w-full h-[2px] rounded-full"
              style={{ backgroundColor: palette.coverInk }}
            />
            <span
              className="block w-2/3 h-[2px] rounded-full opacity-60"
              style={{ backgroundColor: palette.coverInk }}
            />
          </div>
        </div>
      ) : (
        <div
          className="w-full h-full flex flex-col justify-between relative"
          style={{
            backgroundImage: `radial-gradient(circle at 82% 18%, hsla(${palette.accentHue}, 48%, 54%, 0.28), transparent 58%)`,
            padding: '14px 14px 14px 18px',
          }}
        >
          {(palette.coverStyle === 'classic' || palette.coverStyle === 'editorial') && (
            <div
              className="absolute inset-2.5 rounded-[9px] pointer-events-none"
              style={{
                border: '1px solid currentColor',
                opacity: 0.16,
              }}
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <span className="font-ui text-[9px] tracking-[0.16em] uppercase opacity-65 truncate">
              {genre}
            </span>
            <span
              className="w-1.5 h-1.5 rounded-full shrink-0"
              style={{ backgroundColor: palette.accentHex }}
            />
          </div>

          <div className="my-auto py-2">
            <h3 className="font-editorial text-[17px] leading-[1.18] tracking-[-0.015em] font-medium line-clamp-3">
              {title}
            </h3>
            <div
              className="w-6 h-[1.5px] mt-3 rounded-full"
              style={{ backgroundColor: palette.accentHex, opacity: 0.85 }}
            />
          </div>

          <p className="font-ui text-[10px] tracking-[0.06em] uppercase opacity-72 truncate">
            {author}
          </p>
        </div>
      )}

      <div className="folio-cover-sheen absolute inset-0 pointer-events-none" />
      <div
        className="absolute inset-0 rounded-[inherit] pointer-events-none"
        style={{ boxShadow: 'inset 0 0 0 0.5px rgba(255,255,255,0.18)' }}
      />
    </div>
  );
}
