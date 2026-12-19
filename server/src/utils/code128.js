/**
 * Standards-compliant Code 128B (ISO/IEC 15417) barcode pattern encoder.
 * Produces alternating [bar, space, ...] module widths for PDFKit and SVG renderers.
 */

const CODE128_PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312",
  "132212", "221213", "221312", "231212", "112232", "122132", "122231", "113222",
  "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131",
  "311222", "321122", "321221", "312212", "322112", "322211", "212123", "212321",
  "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313",
  "231113", "231311", "112133", "112331", "132131", "113123", "113321", "133121",
  "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224",
  "111422", "121124", "121421", "141122", "141221", "112214", "112412", "122114",
  "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111",
  "111242", "121142", "121241", "114212", "124112", "124211", "411212", "421112",
  "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113",
  "114311", "411113", "411311", "113141", "114131", "311141", "411131",
  "211412", // 103 Start A
  "211214", // 104 Start B
  "211232", // 105 Start C
  "2331112", // 106 Stop (7 elements)
];

const START_B = 104;
const STOP_CODE = 106;

/**
 * Encodes an ASCII (32..126) string into Code 128B bars/spaces.
 *
 * @param {string} rawText
 * @returns {{ text: string, values: number[], widths: number[], totalModules: number, bars: Array<{ x: number, width: number }> }}
 */
function encodeCode128B(rawText) {
  const input = String(rawText ?? "").trim();
  if (!input) {
    throw new Error("Barcode value cannot be empty");
  }

  // Filter/sanitize to printable ASCII 32..126
  let text = "";
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code >= 32 && code <= 126) {
      text += input[i];
    }
  }
  if (!text) {
    throw new Error("Barcode value contains no encodable ASCII characters");
  }

  const values = [START_B];
  let checksum = START_B;

  for (let i = 0; i < text.length; i += 1) {
    const val = text.charCodeAt(i) - 32;
    values.push(val);
    checksum += val * (i + 1);
  }

  const checkDigit = checksum % 103;
  values.push(checkDigit);
  values.push(STOP_CODE);

  const widths = [];
  for (const sym of values) {
    const pattern = CODE128_PATTERNS[sym];
    for (let j = 0; j < pattern.length; j += 1) {
      widths.push(Number(pattern[j]));
    }
  }

  const bars = [];
  let cursor = 0;
  let totalModules = 0;
  for (let i = 0; i < widths.length; i += 1) {
    const w = widths[i];
    if (i % 2 === 0) {
      bars.push({ x: cursor, width: w });
    }
    cursor += w;
    totalModules += w;
  }

  return {
    text,
    values,
    widths,
    totalModules,
    bars,
  };
}

module.exports = {
  CODE128_PATTERNS,
  encodeCode128B,
};
