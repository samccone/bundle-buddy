import { getFileSize, getFileSizeSplit } from "./stringFormats";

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
