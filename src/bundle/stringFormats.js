const mb = 1024 * 1024;
const kb = 1024;

export function getFileSizeSplit(size) {
  if (!size || size === 0) return { value: 0, type: "KB" };
  let value = size && size >= mb ? size / mb : size / kb;
  if (value < 1 || size >= mb) value = value.toFixed(2);
  else value = value.toFixed(0);
  return { value, type: size >= mb ? "MB" : "KB" };
}

export function getFileSize(size) {
  const { value, type } = getFileSizeSplit(size);
  return `${value} ${type}`;
}

function formatPercent(size, total, minLabel) {
  const ratio = total == null ? size : total === 0 ? 0 : size / total;
  let rounded = ratio * 100;

  if (rounded === 0) return "0%";
  if (rounded < 0.1) rounded = minLabel;
  else if (rounded >= 99.5 && rounded < 100) rounded = rounded.toFixed(1);
  else if (rounded < 1) rounded = rounded.toFixed(1);
  else rounded = rounded.toFixed(0);

  rounded = rounded + "%";

  if (rounded === "1.0%") rounded = "1%";
  if (rounded.slice(0, 2) === "0.") rounded = rounded.slice(1);

  return rounded;
}

export const getPercent = (size, total) => formatPercent(size, total, "<.1");

export const getCSSPercent = (size, total) => formatPercent(size, total, ".1");
