package com.videocallapp.p2p

import org.json.JSONObject

object SignalingType {
  const val JOIN_ROOM = "join_room"
  const val JOIN_ACK = "join_ack"
  const val CALL_REQUEST = "call_request"
  const val CALL_ACCEPT = "call_accept"
  const val CALL_REJECT = "call_reject"
  const val SDP_OFFER = "sdp_offer"
  const val SDP_ANSWER = "sdp_answer"
  const val ICE_CANDIDATE = "ice_candidate"
  const val END_CALL = "end_call"
  const val PEER_MEDIA_STATE = "peer_media_state"
}

object SignalingJson {
  fun joinRoom(roomId: String, deviceName: String): String =
    JSONObject()
      .put("type", SignalingType.JOIN_ROOM)
      .put("roomId", roomId)
      .put("deviceName", deviceName)
      .toString()

  fun joinAck(
    roomId: String,
    accepted: Boolean,
    hostName: String,
    reason: String? = null,
  ): String =
    JSONObject()
      .put("type", SignalingType.JOIN_ACK)
      .put("roomId", roomId)
      .put("accepted", accepted)
      .put("hostName", hostName)
      .apply {
        if (reason != null) put("reason", reason)
      }
      .toString()

  fun callRequest(roomId: String, callerName: String): String =
    JSONObject()
      .put("type", SignalingType.CALL_REQUEST)
      .put("roomId", roomId)
      .put("callerName", callerName)
      .toString()

  fun callAccept(roomId: String): String =
    JSONObject()
      .put("type", SignalingType.CALL_ACCEPT)
      .put("roomId", roomId)
      .toString()

  fun callReject(roomId: String, reason: String = "Call declined by host"): String =
    JSONObject()
      .put("type", SignalingType.CALL_REJECT)
      .put("roomId", roomId)
      .put("reason", reason)
      .toString()

  fun sdpOffer(roomId: String, sdp: String): String =
    JSONObject()
      .put("type", SignalingType.SDP_OFFER)
      .put("roomId", roomId)
      .put("sdp", sdp)
      .toString()

  fun sdpAnswer(roomId: String, sdp: String): String =
    JSONObject()
      .put("type", SignalingType.SDP_ANSWER)
      .put("roomId", roomId)
      .put("sdp", sdp)
      .toString()

  fun iceCandidate(
    roomId: String,
    sdpMid: String?,
    sdpMLineIndex: Int,
    candidate: String,
  ): String =
    JSONObject()
      .put("type", SignalingType.ICE_CANDIDATE)
      .put("roomId", roomId)
      .put("sdpMid", sdpMid ?: "")
      .put("sdpMLineIndex", sdpMLineIndex)
      .put("candidate", candidate)
      .toString()

  fun endCall(roomId: String, reason: String = "Call ended"): String =
    JSONObject()
      .put("type", SignalingType.END_CALL)
      .put("roomId", roomId)
      .put("reason", reason)
      .toString()

  fun peerMediaState(
    roomId: String,
    micEnabled: Boolean,
    cameraEnabled: Boolean,
  ): String =
    JSONObject()
      .put("type", SignalingType.PEER_MEDIA_STATE)
      .put("roomId", roomId)
      .put("micEnabled", micEnabled)
      .put("cameraEnabled", cameraEnabled)
      .toString()
}
