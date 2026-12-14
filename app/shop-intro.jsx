import { Shirt, Sparkles } from 'lucide-react'
import { warmWardrobe } from './deferred'

function CampaignArt() {
  return (
    <div className="campaignArt" aria-hidden="true">
      <svg className="popShapes" viewBox="0 0 540 240" fill="none">
        <path
          fill="var(--yellow)"
          d="M182 284Q116 249 142 187Q40 132 157 111Q117 7 230 51Q292 -48 325 42Q403 -13 396 78Q551 61 454 152Q540 200 423 216L444 290Z"
        />
        <path
          stroke="var(--cobalt)"
          strokeWidth="9"
          strokeLinecap="round"
          d="M399 192C430 142 469 250 482 180S398 143 454 198Q479 221 555 150"
        />
        <path
          stroke="white"
          strokeWidth="6"
          strokeLinecap="round"
          d="M106 45L76 23M95 66L54 61M131 29L121 6"
        />
        <path
          fill="#fff"
          d="M49 125 Q56 168 91 169Q55 175 49 214Q41 175 8 169Q43 164 49 125M84 111Q85 127 103 129Q85 132 84 147Q81 132 66 129Q82 126 84 111"
        />
        <path
          fill="var(--tangerine)"
          d="M483 6Q487 41 515 42Q486 46 483 78Q480 46 449 42Q480 39 483 6"
        />
      </svg>
      <img
        className="campaignModel"
        alt=""
        width="408"
        height="368"
        decoding="async"
        src="/img/pop-408.webp"
        srcSet="/img/pop-408.webp 408w, /img/pop-656.webp 656w"
        sizes="(max-width: 480px) 50vw, (max-width: 930px) 245px, 320px"
      />
      <img className="campaignSticker" src="/favicon.svg" alt="" />
    </div>
  )
}

export function ShopIntro({ t, mode, saved, sample, start, studio }) {
  const room = mode.live ? Math.min(mode.available, mode.sessionRemaining ?? 6) : 0
  const preview = mode.loading
    ? t('AI try-on · 1 credit per item', 'Thử ảnh AI · 1 lượt mỗi món')
    : room
      ? t(
          'AI try-on · 1 credit per item · ' + room + ' left',
          'Thử ảnh AI · 1 lượt mỗi món · Còn ' + room + ' lượt',
        )
      : t(
          'AI try-on is unavailable. Mix & match is free.',
          'Hết lượt thử AI. Bạn vẫn có thể phối miễn phí.',
        )
  const example =
    room === 1
      ? t('Top · 1 credit', 'Áo · 1 lượt')
      : room === 2
        ? t('Top + jeans · 2 credits', 'Áo + jean · 2 lượt')
        : t('Full look · 3 credits', 'Cả bộ · 3 lượt')
  if (saved) {
    return (
      <div className="savedIntro">
        <h1>{t('Saved pieces', 'Món đã lưu')}</h1>
        <p>{preview}</p>
      </div>
    )
  }
  return (
    <div className="shopTitle">
      <div className="campaign">
        <CampaignArt />
        <h1>
          {t('Find your ', 'Hôm nay ')}
          <em>
            {t('look', 'mặc gì?')}
            <svg aria-hidden="true" viewBox="0 0 240 20" preserveAspectRatio="none">
              <path
                d="M5 16Q102 -3 235 10Q153 7 66 17"
                stroke="currentColor"
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </em>
        </h1>
        <p>
          {sample
            ? t(
                'Style one top two ways with our sample wardrobe.',
                'Một áo, hai cách phối với tủ đồ mẫu của Nếp.',
              )
            : t(
                'From office to dinner with one change.',
                'Từ công sở đến hẹn tối, chỉ cần đổi một món.',
              )}
        </p>
        {sample ? (
          <div className="sampleActions">
            <button
              className="campaignAction sampleEntry"
              onPointerEnter={warmWardrobe}
              onFocus={warmWardrobe}
              onClick={start}
            >
              <Shirt aria-hidden="true" />
              {t('Try sample looks', 'Thử tủ đồ mẫu')}
            </button>
            <span>{t('Free · No photo needed', 'Miễn phí · Không cần ảnh')}</span>
          </div>
        ) : (
          <button className="campaignAction" onClick={studio}>
            <Sparkles aria-hidden="true" />
            {t('Open outfit studio', 'Mở phòng phối đồ')}
          </button>
        )}
      </div>
      <p className="previewNote">
        {sample && room > 0 ? (
          <>
            <b>{t('AI try-on', 'Thử ảnh AI')}</b>
            <span>
              {' '}
              · {example} · {t(room + ' left', 'Còn ' + room + ' lượt')}
            </span>
            {room < 3 && (
              <span className="fullNote">
                {t('All three pieces need 3 credits', 'Cả ba món cần 3 lượt')}
              </span>
            )}
          </>
        ) : (
          preview
        )}
      </p>
    </div>
  )
}
