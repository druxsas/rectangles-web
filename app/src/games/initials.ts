/** The three letters a player without a profile signs a score with. Checked in the cabinet and again on the server. */
const REFUSED = new Set("ASS FUC FUK FUQ FCK FKU CUM COK COC DIK DIC TIT FAG FGT GAY JEW KKK NAZ NIG NGR NGA SEX SUC SUK VAG WTF KYS RAP PIS POO PUS CNT KUN HOR HOE SLT PED PTA PTO PUT PIJ CUL ORT MRD TET VRG".split(" "));

export const initialsOk = (s: string) => /^[A-Z]{3}$/.test(s) && !REFUSED.has(s);
