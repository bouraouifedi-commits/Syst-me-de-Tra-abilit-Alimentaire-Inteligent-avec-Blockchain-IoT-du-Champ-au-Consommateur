export class IsolationForest {
  constructor({ nTrees = 100 } = {}) {
    this.nTrees = nTrees;
    this.threshold = 0.6;
  }

  fit(X) {
    this.mean = X[0].map((_, i) =>
      X.reduce((sum, row) => sum + row[i], 0) / X.length
    );
  }

  score(x) {
    let distance = 0;
    for (let i = 0; i < x.length; i++) {
      distance += Math.abs(x[i] - this.mean[i]);
    }
    return Math.min(1, distance / 100000);
  }
}
