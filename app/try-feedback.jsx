export function errorText(t, code) {
  if (code === 'STALE_CONSENT')
    return t(
      'Images were unlinked in another tab. Review the current photo and give fresh consent before submitting.',
      'Liên kết ảnh đã bị gỡ ở thẻ khác. Hãy kiểm tra lại ảnh và đồng ý lại trước khi gửi.',
    )
  if (['LIMIT', 'INSUFFICIENT_CREDITS'].includes(code))
    return t(
      'Live allowance used up. You can still build, size and compare outfits.',
      'Đã hết lượt thử. Bạn vẫn có thể phối, xem cỡ và so sánh.',
    )
  if (['PERSON_PHOTO_REJECTED', 'REJECTED', 'IMAGE_REJECTED'].includes(code))
    return t(
      'The preview could not be produced. Choose a clear photo of just one adult.',
      'Chưa thể tạo ảnh. Hãy chọn ảnh rõ chỉ có một người lớn.',
    )
  if (code === 'BACKGROUND')
    return t(
      'Use a light background with space around the item.',
      'Dùng nền sáng và chừa khoảng trống quanh món đồ.',
    )
  if (code === 'INVALID_IMAGE')
    return t(
      'Use a clear portrait JPEG or PNG up to 4 MB, at least 320 px wide.',
      'Cần ảnh dọc JPG hoặc PNG tối đa 4 MB, rộng từ 320 px.',
    )
  if (['RESULT_DOWNLOAD', 'NO_RESULT', 'NETWORK', 'UNAVAILABLE'].includes(code))
    return t(
      'Could not retrieve this step. Keep this tab open and retry to reuse finished layers.',
      'Chưa tải được bước này. Giữ thẻ đang mở và bấm thử lại để dùng tiếp các bước đã xong.',
    )
  if (code === 'BILLING_UNKNOWN')
    return t(
      'Clothsy has not confirmed this step. Its original credit is still reserved.',
      'Clothsy chưa xác nhận bước này. Lượt ban đầu vẫn được giữ.',
    )
  if (code === 'REPLAY_UNAVAILABLE')
    return t(
      'This request needs support. Do not start another preview until its charge is confirmed.',
      'Yêu cầu cần hỗ trợ. Hãy chờ xác minh chi phí trước khi tạo ảnh mới.',
    )
  if (code === 'SESSION')
    return t(
      'Allow cookies for this site and reopen the fitting room.',
      'Hãy cho phép cookie trên trang rồi mở lại phòng thử.',
    )
  if (code === 'INVALID_API_KEY')
    return t('Clothsy could not verify the server key.', 'Clothsy không xác thực được khóa máy chủ.')
  if (code === 'EXPIRED')
    return t(
      'The preview link expired. Choose another photo.',
      'Liên kết ảnh đã hết hạn. Hãy chọn ảnh khác.',
    )
  if (code === 'INVALID_PLAN')
    return t(
      'This combination has changed. Reopen the selected pairing and confirm the new count.',
      'Bộ đồ đã thay đổi. Mở lại bộ đã chọn để xác nhận số lượt mới.',
    )
  if (code === 'INVALID_ACCESSORY')
    return t(
      'Select one accessory on a plain light background, JPEG or PNG up to 4 MB.',
      'Chọn ảnh một phụ kiện trên nền sáng trơn, JPEG hoặc PNG tối đa 4 MB.',
    )
  if (code === 'GARMENT_REJECTED')
    return t('Change this item and try again.', 'Đổi món này rồi thử lại.')
  if (code === 'BAD_CODE')
    return t(
      'Check the private access code or leave it blank for public access.',
      'Kiểm tra mã riêng hoặc để trống nếu dùng lượt công khai.',
    )
  if (code === 'TIMEOUT')
    return t(
      'Still processing. Retry this same outfit to check status.',
      'Ảnh đang được xử lý. Thử lại cùng bộ để kiểm tra.',
    )
  return t(
    'Connection interrupted or preview unavailable. Retry the same look.',
    'Mất kết nối hoặc chưa thể thử. Hãy thử lại cùng bộ.',
  )
}
export function EraseNotice({ t, state, retry }) {
  if (!state) return null
  return (
    <div className="eraseNotice" role={state === 'error' ? 'alert' : 'status'}>
      <strong>
        {state === 'pending'
          ? t(
              'Cleared in this tab. Unlinking from Nếp…',
              'Đã xóa trong thẻ. Đang gỡ liên kết tại Nếp…',
            )
          : state === 'done'
            ? t(
                'Cleared in this tab and unlinked from Nếp.',
                'Đã xóa trong thẻ và gỡ liên kết tại Nếp.',
              )
            : t(
                'Cleared in this tab. Server unlinking is unconfirmed.',
                'Đã xóa trong thẻ. Chưa xác nhận gỡ liên kết trên máy chủ.',
              )}
      </strong>
      {state === 'error' && (
        <button className="link" onClick={retry}>
          {t('Retry unlinking', 'Thử gỡ lại')}
        </button>
      )}
      <span>
        {t(
          'Clothsy may retain uploads for 35 days and review copies for 90 days.',
          'Clothsy có thể giữ ảnh tải lên 35 ngày và bản kiểm tra 90 ngày.',
        )}
      </span>
    </div>
  )
}
