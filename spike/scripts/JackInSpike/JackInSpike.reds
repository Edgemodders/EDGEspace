// Jack-in spike: one dialog choice of our own in the game's dialog list, for the spike app.
// The app calls JackInSpike.Show(title, text) while V stands near the tub and JackInSpike.Hide()
// when V walks away. While the choice shows, the game's "ChoiceApply" input (F, or the pad's
// interact button) raises the quest fact "jackin_spike_used" by one; the app watches that fact.
// A spike: it writes the game's dialog blackboard, so a real dialog nearby would replace it.

public class JackInSpikeListener extends IScriptable {
  protected cb func OnAction(action: ListenerAction, consumer: ListenerActionConsumer) -> Bool {
    if Equals(ListenerAction.GetName(action), n"ChoiceApply") && ListenerAction.IsButtonJustPressed(action) {
      JackInSpike.Used();
    };
  }
}

public class JackInSpikeSystem extends ScriptableSystem {
  private let m_listener: ref<JackInSpikeListener>;
  private let m_shown: Bool;

  public func IsShown() -> Bool {
    return this.m_shown;
  }

  public func Show(title: String, text: String) -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<GameObject> = GetPlayer(game);
    if !IsDefined(player) {
      return;
    };
    let choice: ListChoiceData;
    choice.localizedName = text;
    choice.inputActionName = n"None";
    let hub: ListChoiceHubData;
    hub.id = 5150077;
    hub.title = title;
    hub.activityState = EVisualizerActivityState.Active;
    ArrayPush(hub.choices, choice);
    let hubs: DialogChoiceHubs;
    ArrayPush(hubs.choiceHubs, hub);
    let defs: ref<UIInteractionsDef> = GetAllBlackboardDefs().UIInteractions;
    let board: ref<IBlackboard> = GameInstance.GetBlackboardSystem(game).Get(defs);
    board.SetVariant(defs.DialogChoiceHubs, ToVariant(hubs), true);
    board.SetInt(defs.ActiveChoiceHubID, hub.id, true);
    board.SetInt(defs.SelectedIndex, 0, true);
    if !IsDefined(this.m_listener) {
      this.m_listener = new JackInSpikeListener();
    };
    player.UnregisterInputListener(this.m_listener);
    player.RegisterInputListener(this.m_listener, n"ChoiceApply");
    this.m_shown = true;
  }

  public func Hide() -> Void {
    let game: GameInstance = this.GetGameInstance();
    let player: ref<GameObject> = GetPlayer(game);
    if IsDefined(player) && IsDefined(this.m_listener) {
      player.UnregisterInputListener(this.m_listener);
    };
    if this.m_shown {
      let hubs: DialogChoiceHubs;
      let defs: ref<UIInteractionsDef> = GetAllBlackboardDefs().UIInteractions;
      let board: ref<IBlackboard> = GameInstance.GetBlackboardSystem(game).Get(defs);
      board.SetVariant(defs.DialogChoiceHubs, ToVariant(hubs), true);
    };
    this.m_shown = false;
  }

  public func Used() -> Void {
    if !this.m_shown {
      return;
    };
    let quests: ref<QuestsSystem> = GameInstance.GetQuestsSystem(this.GetGameInstance());
    quests.SetFactStr("jackin_spike_used", quests.GetFactStr("jackin_spike_used") + 1);
  }
}

public abstract class JackInSpike {
  private static func System() -> ref<JackInSpikeSystem> {
    return GameInstance.GetScriptableSystemsContainer(GetGameInstance()).Get(n"JackInSpikeSystem") as JackInSpikeSystem;
  }

  public static func Show(title: String, text: String) -> Bool {
    let system: ref<JackInSpikeSystem> = JackInSpike.System();
    if !IsDefined(system) {
      return false;
    };
    system.Show(title, text);
    return system.IsShown();
  }

  public static func Hide() -> Void {
    let system: ref<JackInSpikeSystem> = JackInSpike.System();
    if IsDefined(system) {
      system.Hide();
    };
  }

  public static func Used() -> Void {
    let system: ref<JackInSpikeSystem> = JackInSpike.System();
    if IsDefined(system) {
      system.Used();
    };
  }
}
