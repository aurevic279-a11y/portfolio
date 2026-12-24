"""UI texts in English (default) and Russian.

The language comes from "language" in settings.json: "en" or "ru".
Texts whose key starts with "cam_" are drawn onto the camera image. Their English
versions are plain ASCII, so they also work with OpenCV's built-in font (used when
Pillow or the Segoe UI font is not available).
"""
DEFAULT_LANGUAGE = "en"

STRINGS = {
    "en": {
        # camera window
        "cam_searching": "Looking for a face...",
        "cam_found_auto": "Face found - please hold still",
        "cam_found_manual": "Face found, press SPACE",
        "cam_look": "Look into the camera...",
        "cam_hint": "SPACE take photo | A auto {state} | ESC later | X skip today",
        "cam_on": "on",
        "cam_off": "off",
        "cam_saved": "Saved",
        # message boxes
        "msg_no_camera": "Could not open the camera. Close other programs that may be using it "
                         "(Zoom, Teams, a browser) and try again.",
        "msg_crash": "DailyFace stopped because of an error. Details are in this file:\n{log}",
        # log.txt
        "log_no_camera": "camera did not open",
        "log_saved": "saved {name}",
        "log_error": "ERROR:\n{trace}",
        # make_timelapse.py
        "tl_help_fps": "video frame rate; photos per second = fps / (fade + 1)",
        "tl_help_fade": "number of blended frames between two photos",
        "tl_help_size": "frame size as WxH (default: taken from settings.json)",
        "tl_help_no_date": "do not print the date on the frames",
        "tl_no_photos": "No photos yet: {folder}",
        "tl_no_faces": "No face was found in any of the photos.",
        "tl_ok": "ok {name}",
        "tl_done": "Done: {count} photo(s)",
        "tl_video": "Video:   {path}",
        "tl_collage": "Collage: {path}",
        "tl_skipped": "Skipped (no face found): {names}",
    },
    "ru": {
        "cam_searching": "Ищу лицо…",
        "cam_found_auto": "Лицо найдено — не двигайтесь",
        "cam_found_manual": "Лицо найдено, жмите ПРОБЕЛ",
        "cam_look": "Смотрите в камеру…",
        "cam_hint": "ПРОБЕЛ снять · A авто {state} · ESC позже · X пропуск",
        "cam_on": "вкл",
        "cam_off": "выкл",
        "cam_saved": "Сохранено",
        "msg_no_camera": "Не удалось открыть камеру. Закройте другие программы, которые её используют "
                         "(Zoom, Teams, браузер), и попробуйте снова.",
        "msg_crash": "DailyFace упал с ошибкой. Подробности в файле:\n{log}",
        "log_no_camera": "камера не открылась",
        "log_saved": "сохранено {name}",
        "log_error": "ОШИБКА:\n{trace}",
        "tl_help_fps": "частота кадров видео; фото в секунду = fps / (fade + 1)",
        "tl_help_fade": "промежуточных кадров плавного перехода",
        "tl_help_size": "размер кадра ШxВ (по умолчанию из settings.json)",
        "tl_help_no_date": "не писать дату на кадрах",
        "tl_no_photos": "Фото пока нет: {folder}",
        "tl_no_faces": "Ни на одном фото не нашлось лицо.",
        "tl_ok": "ok {name}",
        "tl_done": "Готово: {count} фото",
        "tl_video": "Видео:   {path}",
        "tl_collage": "Коллаж:  {path}",
        "tl_skipped": "Пропущены (лицо не найдено): {names}",
    },
}

_language = DEFAULT_LANGUAGE


def set_language(code):
    """Unknown values fall back to English."""
    global _language
    _language = code if code in STRINGS else DEFAULT_LANGUAGE


def tr(key, **values):
    return STRINGS[_language][key].format(**values)
