# transcendence

## Notification event contract

Backend event producers share `NotificationEvent` and `NotificationType` from
`schemas`.

For `account.created`, build a `NotificationEvent` with
`type="account.created"`, the account owner's `user_id`, a timezone-aware
`created_at`, and `meta_data={"platform_name": "GitHub"}`. Generate an
`event_id` for each new action and reuse it when retrying that action.

Call `create_notification_event_handler(event, session)` in the caller's
transaction. The handler writes to `notifications` and uses its unique
`event_id` to deduplicate retries.

The letter generation endpoint emits `draft.created` when it returns a
completed letter, including the server-side template fallback. The same
validated request for the same user reuses its event ID across JSON and
streaming calls. The event stores the platform name in its metadata. The
letter itself is returned to the caller without being stored.
