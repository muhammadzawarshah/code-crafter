import google.generativeai as genai
genai.configure(api_key="AIzaSyDh7vwiLkyaUXZ87Lhu9GdoESDG2VEeyd4")

for m in genai.list_models():
    print(m.name)
