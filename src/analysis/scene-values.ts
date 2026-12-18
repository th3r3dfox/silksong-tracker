interface SceneList<T> {
  readonly serializedList: ReadonlyArray<{
    readonly SceneName: string;
    readonly ID: string;
    readonly Value: T;
  }>;
}

/** The values of a scene list, by scene and ID. */
export type SceneValues<T> = ReadonlyMap<string, ReadonlyMap<string, T>>;

/** Like the game, the last entry wins when one is listed twice. */
export function indexSceneList<T>(list: SceneList<T>): SceneValues<T> {
  const values = new Map<string, Map<string, T>>();
  for (const { SceneName, ID, Value } of list.serializedList) {
    let sceneValues = values.get(SceneName);
    if (sceneValues === undefined) {
      sceneValues = new Map();
      values.set(SceneName, sceneValues);
    }
    sceneValues.set(ID, Value);
  }

  return values;
}
