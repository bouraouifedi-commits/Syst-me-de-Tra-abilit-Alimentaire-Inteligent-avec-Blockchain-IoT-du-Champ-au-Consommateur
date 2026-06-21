export function buildLotFeatures({ statusSeq, timeSeq, docCount, actorCount }) {
  const historyLen = statusSeq.length;

  let invalidJumps = 0;
  let backwards = 0;

  for (let i = 1; i < historyLen; i++) {
    if (statusSeq[i] < statusSeq[i - 1]) backwards++;
    if (statusSeq[i] > statusSeq[i - 1] + 1) invalidJumps++;
  }

  return [
    historyLen,
    docCount,
    actorCount,
    statusSeq[historyLen - 1] || 0,
    invalidJumps,
    backwards
  ];
}
