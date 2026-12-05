import { useState } from "react";
import { LineIdWorkbench } from "../features/lineid";
import { RadioWorkspace } from "./RadioWorkspace";

type View = "lineid" | "radio";

export function Workspace() {
  // 当前任务的主线是谱线红移联合证认，默认进入证认台；原巡天搜寻游戏保留可切换。
  const [view, setView] = useState<View>("lineid");

  if (view === "radio") {
    return <RadioWorkspace onBack={() => setView("lineid")} />;
  }
  return <LineIdWorkbench onOpenRadio={() => setView("radio")} />;
}
