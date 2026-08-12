export type MajorSectionResult = {
  text: string;
  found: boolean;
  occurrences: number;
};

export type CurriculumEvidence = MajorSectionResult & {
  disciplineText?: string;
  disciplineName?: string;
  outlineText: string;
};

function compact(value: string) {
  return value.toLowerCase().replace(/[\s（）()·•—_-]/g, "");
}

function keywordScore(value: string) {
  const keywords = [
    "课程名称",
    "课程代码",
    "学分",
    "专业核心",
    "专业必修",
    "专业选修",
    "培养目标",
    "毕业要求",
  ];
  return keywords.reduce(
    (score, keyword) => score + (value.split(keyword).length - 1),
    0,
  );
}

export function selectMajorSection(
  source: string,
  targetMajor: string,
  maxLength = 100_000,
): MajorSectionResult {
  const major = compact(targetMajor);
  if (!major)
    return { text: source.slice(0, maxLength), found: false, occurrences: 0 };

  const compactSource = compact(source);
  const positions: number[] = [];
  let cursor = 0;
  while ((cursor = compactSource.indexOf(major, cursor)) >= 0) {
    positions.push(cursor);
    cursor += Math.max(1, major.length);
  }
  if (!positions.length)
    return { text: source.slice(0, maxLength), found: false, occurrences: 0 };

  // compactSource 的索引与原文并非一一对应，因此用专业名称首尾字符在原文中寻找候选区段。
  const rawCandidates: number[] = [];
  const variants = [
    targetMajor.trim(),
    targetMajor.replace(/专业$/, "").trim(),
  ].filter(Boolean);
  for (const variant of variants) {
    let index = 0;
    while ((index = source.indexOf(variant, index)) >= 0) {
      rawCandidates.push(index);
      index += variant.length;
    }
  }
  const candidates = [...new Set(rawCandidates)];
  if (!candidates.length)
    return {
      text: source.slice(0, maxLength),
      found: true,
      occurrences: positions.length,
    };

  const ranked = candidates
    .map((position) => {
      const start = Math.max(0, position - 2_000);
      const sample = source.slice(
        start,
        Math.min(source.length, position + Math.min(maxLength, 60_000)),
      );
      return { position, score: keywordScore(sample) };
    })
    .sort((a, b) => b.score - a.score || b.position - a.position);

  const best = ranked[0].position;
  const start = Math.max(0, best - 2_000);
  const text = source.slice(start, Math.min(source.length, start + maxLength));
  return { text, found: true, occurrences: candidates.length };
}

export function selectCurriculumEvidence(
  source: string,
  targetMajor: string,
): CurriculumEvidence {
  const majorResult = selectMajorSection(source, targetMajor, 58_000);
  const outlineText = source.slice(0, 18_000);
  if (!majorResult.found) return { ...majorResult, outlineText };

  const headings = [
    ...source.matchAll(/([^\n\r]{2,30}学科大类本科生培养方案)/g),
  ].map((match) => ({ name: match[1].trim(), index: match.index ?? 0 }));

  // 优先在目录/文档开头寻找“专业 → 学科大类”的层级关系，避免用正文物理顺序误判。
  const directoryRange = Math.min(source.length, 80_000);
  const directory = source.slice(0, directoryRange);
  const majorVariants = [
    targetMajor.trim(),
    targetMajor.replace(/专业$/, "").trim(),
  ];
  const directoryMatches = majorVariants.flatMap((variant) => {
    const matches: number[] = [];
    let index = 0;
    while (variant && (index = directory.indexOf(variant, index)) >= 0) {
      matches.push(index);
      index += variant.length;
    }
    return matches;
  });
  const directoryCandidates = directoryMatches
    .map((majorIndex) => {
      const heading = headings
        .filter(
          (item) => item.index < majorIndex && item.index < directoryRange,
        )
        .at(-1);
      return heading
        ? { heading, distance: majorIndex - heading.index }
        : undefined;
    })
    .filter((item): item is NonNullable<typeof item> => !!item)
    .sort((a, b) => a.distance - b.distance);

  const inferredName = directoryCandidates[0]?.heading.name;
  const matchingHeadings = inferredName
    ? headings.filter((heading) => heading.name === inferredName)
    : [];
  const formalHeading = matchingHeadings
    .map((heading) => ({
      heading,
      score: keywordScore(
        source.slice(
          heading.index,
          Math.min(source.length, heading.index + 58_000),
        ),
      ),
    }))
    .sort(
      (a, b) => b.score - a.score || b.heading.index - a.heading.index,
    )[0]?.heading;

  const anchorSample = majorResult.text.slice(2_000, 2_100);
  const majorAnchor = source.indexOf(anchorSample);
  const fallbackHeading = headings
    .filter((heading) => heading.index <= majorAnchor)
    .at(-1);
  const selectedHeading = formalHeading || fallbackHeading;
  if (!selectedHeading) return { ...majorResult, outlineText };

  const nextHeading = headings.find(
    (heading) =>
      heading.index > selectedHeading.index &&
      heading.name !== selectedHeading.name,
  );
  const disciplineEnd = Math.min(
    nextHeading?.index ?? source.length,
    selectedHeading.index + 58_000,
  );
  return {
    ...majorResult,
    outlineText,
    disciplineName: selectedHeading.name.replace(/本科生培养方案$/, ""),
    disciplineText: source.slice(selectedHeading.index, disciplineEnd),
  };
}
