import { describe, expect, it } from "vitest";
import {
  JALALI_MONTHS,
  WEEKDAYS,
  formatJalali,
  formatJalaliDateTime,
  formatTehranTime,
  isJalaliLeapYear,
  jalaliMonthDays,
  jalaliToGregorian,
  tehranDayKey,
  tehranWeekdayIndex,
  toJalali,
  toTehranGregorian,
} from "./jalali";

/**
 * سنجه مستقل: تقویم فارسی موتور ICU (پیاده‌سازی متفاوت و مستقل از jalaali-js).
 * طبق مستندات jalaali-js، این دو در بازه ۱۸۰۰ تا ۲۲۵۶ میلادی دقیقاً یکسان‌اند.
 */
const intlFormatter = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function intlJalali(iso: string): { jy: number; jm: number; jd: number } {
  const parts = intlFormatter.formatToParts(new Date(iso));
  const pick = (type: Intl.DateTimeFormatPartTypes): number =>
    Number(parts.find((p) => p.type === type)?.value);
  return { jy: pick("year"), jm: pick("month"), jd: pick("day") };
}

describe("تاریخ جلالی — نقاط تکیه تقویمی", () => {
  it("نوروز ۱۴۰۳ (۲۰ مارس ۲۰۲۴) را درست تشخیص می‌دهد", () => {
    expect(toJalali("2024-03-20T00:00:00Z")).toEqual({ jy: 1403, jm: 1, jd: 1 });
  });

  it("نوروز ۱۴۰۴ (۲۱ مارس ۲۰۲۵) را درست تشخیص می‌دهد", () => {
    expect(toJalali("2025-03-21T00:00:00Z")).toEqual({ jy: 1404, jm: 1, jd: 1 });
  });

  it("نوروز ۱۴۰۵ (۲۱ مارس ۲۰۲۶) را درست تشخیص می‌دهد", () => {
    expect(toJalali("2026-03-21T00:00:00Z")).toEqual({ jy: 1405, jm: 1, jd: 1 });
  });

  it("روزهای پایان سال کبیسه و معمولی را درست تشخیص می‌دهد", () => {
    // ۱۴۰۳ کبیسه است: ۳۰ اسفند ۱۴۰۳ = ۲۰ مارس ۲۰۲۵
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(jalaliMonthDays(1403, 12)).toBe(30);
    expect(toJalali("2025-03-20T12:00:00Z")).toEqual({ jy: 1403, jm: 12, jd: 30 });
    expect(toJalali("2025-03-21T12:00:00Z")).toEqual({ jy: 1404, jm: 1, jd: 1 });

    // ۱۴۰۲ کبیسه نیست: ۲۹ اسفند ۱۴۰۲ = ۱۹ مارس ۲۰۲۴
    expect(isJalaliLeapYear(1402)).toBe(false);
    expect(jalaliMonthDays(1402, 12)).toBe(29);
    expect(toJalali("2024-03-19T12:00:00Z")).toEqual({ jy: 1402, jm: 12, jd: 29 });
  });

  it("سال ۱۴۰۴ کبیسه نیست", () => {
    expect(isJalaliLeapYear(1404)).toBe(false);
    expect(jalaliMonthDays(1404, 12)).toBe(29);
  });

  it("تبدیل جلالی به میلادی دقیقاً معکوس است", () => {
    expect(jalaliToGregorian(1403, 1, 1)).toEqual({ gy: 2024, gm: 3, gd: 20 });
    expect(jalaliToGregorian(1404, 1, 1)).toEqual({ gy: 2025, gm: 3, gd: 21 });
    expect(jalaliToGregorian(1405, 1, 1)).toEqual({ gy: 2026, gm: 3, gd: 21 });
  });
});

describe("تاریخ جلالی — مرز منطقه زمانی تهران", () => {
  it("ساعت ۲۰:۳۰ UTC را به روز بعد تهران نسبت می‌دهد (۰۰:۰۰)", () => {
    expect(tehranDayKey("2026-12-16T20:30:00Z")).toBe("2026-12-17");
    expect(toTehranGregorian("2026-12-16T20:30:00Z")).toEqual({
      gy: 2026,
      gm: 12,
      gd: 17,
    });
  });

  it("ساعت ۲۰:۰۰ UTC هنوز همان روز تهران است (۲۳:۳۰)", () => {
    expect(tehranDayKey("2026-12-16T20:00:00Z")).toBe("2026-12-16");
  });

  it("روز هفته تهران را درست محاسبه می‌کند", () => {
    // ۱۶ دسامبر ۲۰۲۶ چهارشنبه است
    expect(tehranWeekdayIndex("2026-12-16T10:30:00Z")).toBe(3);
    expect(WEEKDAYS[3]).toBe("چهارشنبه");
    expect(WEEKDAYS[6]).toBe("شنبه");
    expect(WEEKDAYS[0]).toBe("یکشنبه");
  });
});

describe("تاریخ جلالی — تطابق با موتور ICU (سنجه مستقل)", () => {
  it("از ۲۰۲۰ تا ۲۰۴۰ با تقویم فارسی ICU موافق است", () => {
    const start = Date.UTC(2020, 0, 1);
    const end = Date.UTC(2040, 11, 31);
    const step = 3 * 24 * 60 * 60 * 1000;
    let compared = 0;

    for (let t = start; t <= end; t += step) {
      const iso = new Date(t).toISOString();
      const mine = toJalali(iso);
      const theirs = intlJalali(iso);
      expect(mine, `تاریخ ${iso}`).toEqual(theirs);
      compared++;
    }

    expect(compared).toBeGreaterThan(2400);
  });
});

describe("تاریخ جلالی — یکپارچگی ساختاری تقویم", () => {
  it("بازگشت جلالی → میلادی → جلالی برای هر روز از ۲۰۲۰ تا ۲۰۳۵ درست است", () => {
    const start = Date.UTC(2020, 0, 1);
    const end = Date.UTC(2035, 11, 31);

    for (let t = start; t <= end; t += 24 * 60 * 60 * 1000) {
      const g = new Date(t);
      const j = toJalali(g);
      const back = jalaliToGregorian(j.jy, j.jm, j.jd);

      expect(back.gy).toBe(g.getUTCFullYear());
      expect(back.gm).toBe(g.getUTCMonth() + 1);
      expect(back.gd).toBe(g.getUTCDate());
    }
  });

  it("طول ماه‌ها با قواعد تقویم جلالی و مجموع سال با کبیس بودن می‌خواند", () => {
    for (let jy = 1380; jy <= 1440; jy++) {
      let total = 0;
      for (let jm = 1; jm <= 12; jm++) {
        const days = jalaliMonthDays(jy, jm);
        if (jm <= 6) expect(days, `ماه ${jm} سال ${jy}`).toBe(31);
        else if (jm <= 11) expect(days, `ماه ${jm} سال ${jy}`).toBe(30);
        else expect(days, `ماه ${jm} سال ${jy}`).toBeGreaterThanOrEqual(29);
        total += days;
      }
      const expected = isJalaliLeapYear(jy) ? 366 : 365;
      expect(total, `مجموع سال ${jy}`).toBe(expected);
    }
  });
});

describe("قالب‌بندی تاریخ جلالی", () => {
  const sample = "2026-12-16T10:30:00Z";

  it("قالب کوتاه با ارقام فارسی", () => {
    expect(formatJalali(sample)).toBe("۱۴۰۵/۰۹/۲۵");
  });

  it("قالب کوتاه با ارقام لاتین", () => {
    expect(formatJalali(sample, { digits: "en" })).toBe("1405/09/25");
  });

  it("قالب بلند با نام ماه فارسی", () => {
    expect(formatJalali(sample, { style: "long" })).toBe("۲۵ آذر ۱۴۰۵");
  });

  it("قالب بلند با افزودن نام روز هفته", () => {
    expect(formatJalali(sample, { style: "long", weekday: true })).toBe(
      "چهارشنبه ۲۵ آذر ۱۴۰۵",
    );
  });

  it("ساعت تهران را با ارقام فارسی نشان می‌دهد", () => {
    expect(formatTehranTime(sample)).toBe("۱۴:۰۰");
    expect(formatTehranTime(sample, "en")).toBe("14:00");
  });

  it("تاریخ و ساعت را با هم نمایش می‌دهد", () => {
    // نام ماه همیشه فارسی می‌ماند؛ فقط ارقام تغییر می‌کنند
    expect(formatJalaliDateTime(sample, "en")).toBe("25 آذر 1405 — 14:00");
  });

  it("نام ماه‌ها و روزها کامل و به ترتیب است", () => {
    expect(JALALI_MONTHS).toHaveLength(12);
    expect(JALALI_MONTHS[0]).toBe("فروردین");
    expect(JALALI_MONTHS[11]).toBe("اسفند");
    expect(WEEKDAYS).toHaveLength(7);
  });

  it("ورودی نامعتبر خطا می‌دهد", () => {
    expect(() => toJalali("این یک تاریخ نیست")).toThrow(TypeError);
    expect(() => formatJalali(Number.NaN)).toThrow(TypeError);
  });
});
