package com.expensetracker.api.rest.ai.dto;

/** What kind of reply the assistant gave. Only ANSWER replies carry money figures or cards. */
public enum ReplyType {
    SMALL_TALK, ANSWER, CLARIFY, HELP
}
