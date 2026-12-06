export const TOOLTIP_SHARED={
 'hud.publicHistory':{title:'公开历史记录',tag:'公开状态',effect:'回看已经公开的回合动作与结果；未揭晓的记录继续显示未知。',tip:'历史数据不会揭示下一轮暗牌、未公开暗票或隐藏赛道事件。'},
 'hud.formulaPreview':{title:'算式预览标尺',tag:'公开机制',effect:'把你当前草稿的计算值与目标比较，距离越小越接近本轮目标。',tip:'只读取自己的组牌草稿，不展示其他人的封存算式。'},
};
export const TOOLTIP_SHARED_COVERAGE=[{area:'共享战场图表',tooltipKeys:Object.keys(TOOLTIP_SHARED),elements:['公开历史色块／读数','自己的算式预览'],sourceFiles:['src/v3/MainPanels.tsx','src/v3/DeathPanels.tsx','src/v3/StrategicPanels.tsx']}];
