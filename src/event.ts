import type { Logger } from 'pino'

type TypedEvent = { type: PropertyKey }

export type TypeEventMap<T extends TypedEvent> = {
  [Event in T as Event['type']]: Event
}

export type EventContext<State, Event extends TypedEvent> = {
  state: State
  event: Event
}

type EventListener<State, Event extends TypedEvent> = (ctx: EventContext<State, Event>) => Promise<void>

type EventListenerList<State> = Set<EventListener<State, TypedEvent>>

type EventListenersMap<State, Events> = Map<keyof Events, EventListenerList<State>>

export type RemoveListenerFn = () => boolean

export class EventManager<State, Events extends TypeEventMap<TypedEvent>> {
  private readonly logger: Logger
  private readonly listeners: EventListenersMap<State, Events>

  /**
   * Creates an event manager with no listeners.
   *
   * @param logger - Parent logger used to report listener errors.
   */
  constructor(logger: Logger) {
    this.logger = logger.child({ component: 'event-manager' })
    this.listeners = new Map()
  }

  /**
   * Registers a listener for an event type. Each function is registered only once per event type.
   *
   * @param eventType - Type of event to listen for.
   * @param listener - Function to call with the event context.
   * @returns A function that returns true if it removed the listener.
   */
  on<Event extends keyof Events>(eventType: Event, listener: EventListener<State, Events[Event]>): RemoveListenerFn {
    let eventTypeListeners = this.listeners.get(eventType) ?? new Set()
    let typedListener = listener as EventListener<State, TypedEvent>
    eventTypeListeners.add(typedListener)
    this.listeners.set(eventType, eventTypeListeners)

    return () => eventTypeListeners.delete(typedListener)
  }

  /**
   * Calls matching listeners in registration order and waits for each one.
   * If a listener fails, logs the error and continues with the next listener.
   *
   * @param ctx - State and event to pass to each listener.
   */
  async emit<Event extends keyof Events>(ctx: EventContext<State, Events[Event]>) {
    const listeners = this.listeners.get(ctx.event.type)
    if (listeners === undefined) {
      return
    }

    for (const listener of listeners) {
      try {
        await listener(ctx)
      } catch (error: unknown) {
        this.logger.error({ err: error }, 'listener error')
      }
    }
  }
}
