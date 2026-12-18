// A user's photo, or the first letter of their name if they have none.
// `user` may be missing (e.g. a deleted account), which shows "?".
export default function Avatar({ user, size = 'sm' }) {
  return (
    <span className={`avatar avatar--${size}`}>
      {user?.avatarUrl ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" /> : (user?.name?.charAt(0) ?? '?').toUpperCase()}
    </span>
  );
}
