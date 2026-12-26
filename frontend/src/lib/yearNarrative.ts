import type { YearLog } from './trainingLog';

// 年度叙事 — 把年卡里的数字翻成「这是怎样的一年」。
// 规则化生成而非模板堆砌:每句话都对应一条可验证的判据,
// 判据不成立就不出这句(宁可少说,不说套话)。

// 突破年:里程同比涨幅 ≥ 25%
const BREAKOUT_RATIO = 0.25;
// 调整年:里程同比跌幅 ≥ 25%
const REBUILD_RATIO = -0.25;

const MONTH_CN = ['一','二','三','四','五','六','七','八','九','十','十一','十二'];

export interface YearStory {
  // 开篇定性:这一年是什么年
  headline: string;
  // 展开:跑量走向 + 训练密度 + 峰值
  body: string;
  // 成绩落点:PB 情况
  record: string | null;
}

export const yearStory = (
  year: YearLog,
  lifetimeBestSeconds: Map<string, number>
): YearStory => {
  const prev = year.prev;
  const pbCount = year.personalRecords.filter(
    (pb) => lifetimeBestSeconds.get(pb.key) === pb.seconds
  ).length;

  // 定性:同比涨跌优先,无同比则按活跃度描述
  let headline: string;
  if (prev?.distanceRatio != null && prev.distanceRatio >= BREAKOUT_RATIO) {
    headline = '跑量突破的一年';
  } else if (prev?.distanceRatio != null && prev.distanceRatio <= REBUILD_RATIO) {
    headline = '收缩调整的一年';
  } else if (prev) {
    headline = '稳定推进的一年';
  } else {
    headline = '有记录以来的起点';
  }

  // 展开句
  const parts: string[] = [];
  parts.push(`全年跑了 ${year.count} 次、${year.distanceKm}km`);
  if (prev) {
    const d = prev.distanceKmDelta;
    parts.push(
      Math.abs(d) < 0.05
        ? `与 ${prev.year} 基本持平`
        : `较 ${prev.year} ${d > 0 ? '多' : '少'}了 ${Math.abs(d).toFixed(0)}km`
    );
  }
  parts.push(`${year.activeWeeks} 周里有跑动`);
  if (year.peakMonth) {
    parts.push(
      `${MONTH_CN[year.peakMonth.month - 1]}月堆到全年最高的 ${year.peakMonth.km}km`
    );
  }
  const body = parts.join('，') + '。';

  // 成绩句
  let record: string | null = null;
  if (pbCount > 0) {
    const names = year.personalRecords
      .filter((pb) => lifetimeBestSeconds.get(pb.key) === pb.seconds)
      .map((pb) => pb.label)
      .join('、');
    record =
      pbCount === year.personalRecords.length
        ? `${names} 全部刷进生涯最好成绩。`
        : `${names} 刷新了生涯最好成绩。`;
  } else if (prev && prev.avgPaceSecDelta > 0) {
    record = `平均配速较 ${prev.year} 慢了 ${prev.avgPaceSecDelta}s/km，没有新的生涯纪录。`;
  }

  return { headline, body, record };
};
