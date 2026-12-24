import {
  getCSSPercent,
  getFileSize,
  getFileSizeSplit,
  getPercent,
} from "./stringFormats";

it("formats zero and empty sizes without undefined", () => {
  expect(getFileSizeSplit(0)).toEqual({ value: 0, type: "KB" });
  expect(getFileSize(0)).toBe("0 KB");
  expect(getFileSize(undefined)).toBe("0 KB");
});

it("formats KB and MB sizes", () => {
  expect(getFileSize(512)).toBe("0.50 KB");
  expect(getFileSize(2048)).toBe("2 KB");
  expect(getFileSize(1.5 * 1024 * 1024)).toBe("1.50 MB");
});

it("treats single-arg percent calls as ratios and two-arg calls as fractions", () => {
  expect(getPercent(1)).toBe("100%");
  expect(getPercent(0)).toBe("0%");
  expect(getPercent(0.5)).toBe("50%");
  expect(getPercent(0.005)).toBe(".5%");
  expect(getPercent(0.0096)).toBe("1%");
  expect(getPercent(0.996)).toBe("99.6%");
  expect(getPercent(0.0001)).toBe("<.1%");
  expect(getCSSPercent(0.0001)).toBe(".1%");

  expect(getCSSPercent(1, 3)).toBe("33%");
  expect(getCSSPercent(1, 10000)).toBe(".1%");
  expect(getPercent(1, 10000)).toBe("<.1%");
  expect(getCSSPercent(0, 3)).toBe("0%");
  expect(getCSSPercent(0, 0)).toBe("0%");
  expect(getCSSPercent(3, 3)).toBe("100%");
});
