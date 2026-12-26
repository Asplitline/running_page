import {
  durationToSeconds,
  personalRecords,
  aerobicEfficiency,
  efficiencyByMonth,
  paceHrScatter,
  paceSeconds,
} from './analytics';
import type { Activity } from '@/data/types';

// 最小活动工厂，只填测试关心的字段
const mk = (over: Partial<Activity>): Activity =>
  ({
    run_id: 1,
    name: 'test',
    distance: 5000,
    moving_time: '0:25:00',
    type: 'Run',
    subtype: '',
    start_date: '2024-03-20 00:00:00',
    start_date_local: '2024-03-20 08:00:00',
    location_country: '',
    has_gps: false,
    average_heartrate: 150,
    max_heartrate: 165,
    average_speed: 3.3,
    average_cadence: 185,
    cadence_trend: null,
    split_paces: null,
    split_heart_rates: null,
    elevation_gain: 0,
    ...over,
  }) as Activity;

describe('durationToSeconds', () => {
  it('解析 H:MM:SS', () => {
    expect(durationToSeconds('1:02:03')).toBe(3723);
  });
  it('去微秒', () => {
    expect(durationToSeconds('0:25:00.123456')).toBe(1500);
  });
  it('MM:SS(无小时)', () => {
    expect(durationToSeconds('25:00')).toBe(1500);
  });
  it('空串 → 0', () => {
    expect(durationToSeconds('')).toBe(0);
  });
});

describe('personalRecords', () => {
  it('取各距离用时最短', () => {
    const acts = [
      mk({ run_id: 1, distance: 5000, moving_time: '0:25:00' }),
      mk({ run_id: 2, distance: 5010, moving_time: '0:22:00' }), // 更快的 5K
      mk({ run_id: 3, distance: 10000, moving_time: '0:50:00' }),
    ];
    const pbs = personalRecords(acts);
    const p5k = pbs.find((p) => p.key === '5k');
    expect(p5k?.activity.run_id).toBe(2);
    expect(p5k?.seconds).toBe(1320);
    expect(pbs.find((p) => p.key === '10k')?.activity.run_id).toBe(3);
  });
  it('无匹配距离 → 该档缺省', () => {
    const pbs = personalRecords([mk({ distance: 3000 })]);
    expect(pbs.find((p) => p.key === '5k')).toBeUndefined();
  });
  it('空数组 → 空', () => {
    expect(personalRecords([])).toEqual([]);
  });
  // 真实数据里骑行曾以 32:53 抢走 10K PB (跑者实际 52:00)，骑行同距离用时远短于跑步
  it('排除非 Run 类型', () => {
    const acts = [
      mk({
        run_id: 1,
        type: 'cycling',
        distance: 10000,
        moving_time: '0:30:00',
      }),
      mk({
        run_id: 2,
        type: 'hiking',
        distance: 10000,
        moving_time: '0:40:00',
      }),
      mk({ run_id: 3, type: 'Run', distance: 10000, moving_time: '0:50:00' }),
    ];
    const p10k = personalRecords(acts).find((p) => p.key === '10k');
    expect(p10k?.activity.run_id).toBe(3);
    expect(p10k?.seconds).toBe(3000);
  });
  it('全部为非 Run → 该档整个消失，而非退而求其次', () => {
    expect(personalRecords([mk({ type: 'cycling', distance: 10000 })])).toEqual(
      []
    );
  });
});

describe('paceSeconds', () => {
  it('用时 ÷ 距离优先于手表的 average_speed', () => {
    // 10km / 50 分 = 300 秒每公里，average_speed 说的是 400
    expect(
      paceSeconds(
        mk({ distance: 10000, moving_time: '0:50:00', average_speed: 2.5 })
      )
    ).toBe(300);
  });
  it('用时没记全、比最快一公里还快得多时，退回 average_speed', () => {
    // 真实数据 2025-04-18
    const broken = mk({
      distance: 5800,
      moving_time: '0:11:44',
      average_speed: 3.04,
      split_paces: [
        { km: 1, pace_seconds: 313 },
        { km: 2, pace_seconds: 314 },
      ],
    });
    expect(paceSeconds(broken)).toBe(329);
  });
  it('间歇跑的平均略快于最快一公里是正常的，仍用用时 ÷ 距离', () => {
    // 真实数据 2025-05-24，分段含组间休息
    const intervals = mk({
      distance: 7110,
      moving_time: '0:31:34',
      average_speed: 3.69,
      split_paces: [{ km: 1, pace_seconds: 293 }],
    });
    expect(paceSeconds(intervals)).toBe(266);
  });
  it('时长缺失时回退 average_speed', () => {
    expect(paceSeconds(mk({ moving_time: '', average_speed: 2.5 }))).toBe(400);
  });
  it('两者都缺返回 null', () => {
    expect(paceSeconds(mk({ moving_time: '', average_speed: 0 }))).toBeNull();
  });
});

describe('aerobicEfficiency', () => {
  it('保留小数，相近的两次能分出高低', () => {
    const slow = aerobicEfficiency(
      mk({ moving_time: '0:30:45', average_heartrate: 150 })
    )!;
    const fast = aerobicEfficiency(
      mk({ moving_time: '0:30:20', average_heartrate: 150 })
    )!;
    expect(fast).toBeGreaterThan(slow);
  });
  it('speed/hr × 100', () => {
    expect(
      aerobicEfficiency(
        mk({ distance: 5000, moving_time: '0:33:20', average_heartrate: 125 })
      )
    ).toBe(2);
  });
  it('无心率 → null', () => {
    expect(aerobicEfficiency(mk({ average_heartrate: null }))).toBeNull();
  });
});

describe('efficiencyByMonth', () => {
  it('按月聚合并排序', () => {
    const acts = [
      mk({
        start_date_local: '2024-03-20 08:00:00',
        average_speed: 3.0,
        average_heartrate: 150,
      }),
      mk({
        start_date_local: '2024-03-25 08:00:00',
        average_speed: 3.6,
        average_heartrate: 150,
      }),
      mk({
        start_date_local: '2024-02-01 08:00:00',
        average_speed: 3.0,
        average_heartrate: 150,
      }),
    ];
    const pts = efficiencyByMonth(acts);
    expect(pts.map((p) => p.month)).toEqual(['2024-02', '2024-03']);
    expect(pts[1].count).toBe(2);
  });
  it('跳过无心率', () => {
    expect(efficiencyByMonth([mk({ average_heartrate: null })])).toEqual([]);
  });
  // 骑行同心率下速度天然更高，混入会把当月效率顶出假尖峰
  it('排除非 Run 类型', () => {
    const pts = efficiencyByMonth([
      mk({ distance: 5000, moving_time: '0:33:20', average_heartrate: 125 }),
      mk({ type: 'cycling', distance: 10000, moving_time: '0:33:20' }),
    ]);
    expect(pts).toHaveLength(1);
    expect(pts[0].value).toBe(2);
    // count 必须是 1：证明骑行是被排除，而非算进去后碰巧数值相同
    expect(pts[0].count).toBe(1);
  });
});

describe('paceHrScatter', () => {
  it('配速 (秒/km) 取用时 ÷ 距离', () => {
    const pts = paceHrScatter([
      mk({ run_id: 7, average_speed: 3.0, average_heartrate: 150 }),
    ]);
    expect(pts).toEqual([
      { runId: 7, paceSecPerKm: 300, hr: 150, distanceKm: 5 },
    ]);
  });
  it('跳过无心率或算不出配速', () => {
    expect(paceHrScatter([mk({ average_heartrate: null })])).toEqual([]);
    expect(paceHrScatter([mk({ moving_time: '', average_speed: 0 })])).toEqual(
      []
    );
  });
  it('排除非 Run 类型', () => {
    expect(paceHrScatter([mk({ type: 'cycling' })])).toEqual([]);
  });
});

// 面向契约而非单个函数：本文件所有聚合口径都只认 Run。
// 将来新增聚合函数若忘了过滤，这里会红，提示此处有统一口径。
describe('分析口径契约：非 Run 不得进入 PB/效率计算', () => {
  const mixed = [
    mk({ run_id: 1, distance: 10000, moving_time: '0:50:00' }),
    mk({ run_id: 2, distance: 42195, moving_time: '4:00:00' }),
    // 以下非 Run 全部刻意设成"更优"，能抢占才说明过滤失效
    mk({
      run_id: 91,
      type: 'cycling',
      distance: 10000,
      moving_time: '0:30:00',
    }),
    mk({ run_id: 92, type: 'hiking', distance: 42195, moving_time: '2:00:00' }),
    mk({ run_id: 93, type: 'other', average_speed: 9.9 }),
  ];
  const runIds = [1, 2];

  it('personalRecords 只产出 Run', () => {
    for (const pb of personalRecords(mixed)) {
      expect(runIds).toContain(pb.activity.run_id);
    }
  });
  it('efficiencyByMonth 计入条数等于 Run 条数', () => {
    const total = efficiencyByMonth(mixed).reduce((s, p) => s + p.count, 0);
    expect(total).toBe(runIds.length);
  });
  it('paceHrScatter 只产出 Run', () => {
    expect(
      paceHrScatter(mixed)
        .map((p) => p.runId)
        .sort()
    ).toEqual(runIds);
  });
});
