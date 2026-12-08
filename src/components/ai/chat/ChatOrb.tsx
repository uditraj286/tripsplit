/** The assistant's face: a glowing brand-orange orb with two eyes. Pure CSS, decorative. */
export function ChatOrb({
  size = "hero",
  thinking = false,
}: {
  size?: "hero" | "launcher" | "avatar";
  thinking?: boolean;
}) {
  return (
    <span aria-hidden="true" className="chat-orb" data-size={size} data-thinking={thinking}>
      <i />
      <i />
    </span>
  );
}
