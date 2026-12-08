"use client";

import { ChatCard } from "@/components/ai/chat/ChatCard";
import { useFocusStop } from "@/components/ai/chat/useTripChat";
import { TravelImage } from "@/components/ui/TravelImage";
import { placePhoto, SKY_PHOTO } from "@/lib/imagery";

/** The Ask TripSplit tab: the chat card centred on a soft, blurred photo of where the group is heading. */
export function AssistantView() {
  const stop = useFocusStop();
  const photo = (stop && placePhoto(stop.name)) ?? SKY_PHOTO;
  return (
    <div className="chat-backdrop">
      <span aria-hidden="true" className="chat-backdrop-photo">
        <TravelImage photo={photo} sizes="100vw" priority />
      </span>
      <ChatCard />
    </div>
  );
}
