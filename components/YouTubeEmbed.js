import { youtubeId } from "../lib/walkthroughs";

/** A YouTube video from a normal YouTube link (privacy-enhanced embed). Nothing for other links. */
export default function YouTubeEmbed({ url, title }) {
  const id = youtubeId(url);
  if (!id) return null;
  return (
    <div style={{ position: "relative", aspectRatio: "16 / 9", maxWidth: "46rem", borderRadius: 10, overflow: "hidden", border: "1px solid var(--line)", background: "#000" }}>
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}`}
        title={title ? `Video: ${title}` : "Video"}
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    </div>
  );
}
