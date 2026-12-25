package com.expensetracker;

import java.util.*;
import org.springframework.core.MethodParameter;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.*;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;
import com.expensetracker.api.rest.auth.dto.MessageResponse;

@RestControllerAdvice
public class ApiErrors implements ResponseBodyAdvice<Object> {
    public boolean supports(MethodParameter type,Class<? extends HttpMessageConverter<?>> converter) {
        return org.springframework.http.converter.json.MappingJackson2HttpMessageConverter.class.isAssignableFrom(converter);
    }

    public static Map<String,Object> body(int status) {
        var data=new LinkedHashMap<String,Object>();
        String code=switch(status) {
            case 400,422 -> "VALIDATION";
            case 401 -> "AUTH_INVALID";
            case 403 -> "FORBIDDEN";
            case 404 -> "NOT_FOUND";
            case 409 -> "CONFLICT";
            case 429 -> "RATE_LIMITED";
            default -> status>=500?"SERVER_ERROR":"REQUEST_FAILED";
        };
        data.put("code",code);
        data.put("message",switch(code){
            case "VALIDATION" -> "Check the fields and try again.";
            case "AUTH_INVALID" -> "Sign in again.";
            case "FORBIDDEN" -> "You don't have access to this action.";
            case "NOT_FOUND" -> "We couldn't find this item.";
            case "RATE_LIMITED" -> "Please wait and try again.";
            case "CONFLICT" -> "This record already exists or has changed.";
            default -> "We couldn't complete this request. Try again.";
        });
        data.put("requestId",UUID.randomUUID().toString());
        return data;
    }

    public Object beforeBodyWrite(Object value,MethodParameter method,MediaType type,
            Class<? extends HttpMessageConverter<?>> converter,ServerHttpRequest request,ServerHttpResponse response) {
        if (!(response instanceof ServletServerHttpResponse servlet)) return value;
        int status=servlet.getServletResponse().getStatus();
        if (status<400) return value;
        var data=body(status);
        if (status==400 && value instanceof Map<?,?> amounts && amounts.get("remainingPaise") instanceof Number remaining)
            data.put("remainingPaise",remaining);
        if (value instanceof MessageResponse message) data.put("message",message.message());
        // Handlers that already wrote a specific message (e.g. the first invalid field) keep it.
        if (value instanceof Map<?,?> own && own.get("message") instanceof String text && !text.isBlank()) data.put("message",text);
        if (value instanceof Map<?,?> map && map.get("errors") instanceof Map<?,?> fields) {
            data.put("fieldErrors",fields);
            data.put("errors",fields);
        }
        return data;
    }
}