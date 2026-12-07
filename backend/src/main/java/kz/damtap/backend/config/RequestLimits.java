package kz.damtap.backend.config;

import jakarta.validation.constraints.*;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.validation.annotation.Validated;

@ConfigurationProperties(prefix = "app")
@Validated
public record RequestLimits(
    @Min(1) int publicWriteLimitPerMinute,
    @Min(1) int globalWriteLimitPerMinute,
    @DefaultValue("120") @Min(1) int adminAttemptsPerMinute,
    @DefaultValue("16384") @Min(1024) @Max(1048576) int maxBodyBytes) {}
