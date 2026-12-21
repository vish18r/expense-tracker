package com.expensetracker;

import java.util.Locale;
import java.util.Map;
import javax.sql.DataSource;
import org.springframework.jdbc.core.ColumnMapRowMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

/** Keep JSON field names identical for H2 and Postgres. */
final class ShopQueries extends JdbcTemplate {
    ShopQueries(DataSource source) { super(source); }

    @Override
    protected RowMapper<Map<String,Object>> getColumnMapRowMapper() {
        return new ColumnMapRowMapper() {
            @Override protected String getColumnKey(String key) {
                return key.toLowerCase(Locale.ROOT);
            }
        };
    }
}