require 'cgi'

module RedmineCkeditor
  module ApplicationHelperPatch
    include RedmineCkeditor::Helper

    def format_activity_description(text)
      if RedmineCkeditor.enabled?
        normalized = text.to_s
                         .gsub(%r{<br\s*/?>|</(p|div|li|h[1-6]|tr|blockquote)>}i, ' ')
        plain = CGI.unescapeHTML(strip_tags(normalized)).gsub(/\s+/, ' ').strip

        super(truncate(plain, length: 120))
      else
        super
      end
    end
  end
end